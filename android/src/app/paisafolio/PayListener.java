package app.paisafolio;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

// Payment messages from the apps the person ticked. Everything else is ignored unread, and
// what is kept stays in this app's private storage until the page has dealt with it.
public class PayListener extends NotificationListenerService {
    static final String APPS = "payApps", QUEUE = "payQueue", SEEN = "paySeen", STATS = "payStats", PAUSED = "payPaused", TEST = "paytest";
    static final int MAX = 60;
    static final long SAME_MS = 10 * 60 * 1000L;

    // The page reads messages properly; this only keeps out what is clearly not a payment.
    static final Pattern SUM = Pattern.compile("(\\b(rs|npr)\\b\\.?|रु\\.?)\\s*\\d|\\d\\s*(npr|rs)\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern PAID = Pattern.compile("\\b(paid|debited|credited|spent|sent|received|transferred|withdrawn|withdrawal|deposited|purchased?|payment|deducted|recharged?|top ?up|refund(ed)?|loaded)\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern NOT = Pattern.compile("\\b(otp|verification code|one.time)\\b", Pattern.CASE_INSENSITIVE);

    static volatile boolean connected;

    static boolean looksPaid(String t) { return SUM.matcher(t).find() && PAID.matcher(t).find() && !NOT.matcher(t).find(); }

    static Set<String> apps(Context c) { return InboxJob.prefs(c).getStringSet(APPS, Collections.emptySet()); }

    static void setApps(Context c, String json) {
        Set<String> out = new HashSet<>();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length() && i < 100; i++) out.add(a.getString(i));
        } catch (JSONException e) { return; }
        InboxJob.prefs(c).edit().putStringSet(APPS, out).apply();
    }

    static boolean allowed(Context c) {
        String on = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        if (on == null) return false;
        for (String s : on.split(":")) {
            ComponentName n = ComponentName.unflattenFromString(s);
            if (n != null && c.getPackageName().equals(n.getPackageName())) return true;
        }
        return false;
    }

    // Every app with an icon in the launcher, and whether it is ticked.
    // Names take a moment to load, so the page asks for them on another thread first.
    static String list(Context c) {
        JSONArray out = new JSONArray();
        PackageManager pm = c.getPackageManager();
        Set<String> on = apps(c), seen = new HashSet<>();
        for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            String id = r.activityInfo.packageName;
            if (id.equals(c.getPackageName()) || !seen.add(id)) continue;
            try { out.put(new JSONObject().put("id", id).put("name", String.valueOf(r.loadLabel(pm))).put("on", on.contains(id))); }
            catch (JSONException ignored) {}
        }
        return out.toString();
    }

    static synchronized String queue(Context c) { return InboxJob.prefs(c).getString(QUEUE, "[]"); }

    static synchronized void done(Context c, String ids) {
        try {
            Set<String> gone = new HashSet<>();
            JSONArray a = new JSONArray(ids), q = new JSONArray(queue(c)), left = new JSONArray();
            for (int i = 0; i < a.length(); i++) gone.add(a.getString(i));
            for (int i = 0; i < q.length(); i++) if (!gone.contains(q.getJSONObject(i).getString("id"))) left.put(q.get(i));
            InboxJob.prefs(c).edit().putString(QUEUE, left.toString()).apply();
        } catch (JSONException ignored) {}
    }

    // The app's icon as a small data: image.
    static String icon(Context c, String pkg) {
        try {
            Drawable d = c.getPackageManager().getApplicationIcon(pkg);
            Bitmap b = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888);
            d.setBounds(0, 0, 96, 96);
            d.draw(new Canvas(b));
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
            b.recycle();
            return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) { return ""; }
    }

    static String health(Context c) {
        try {
            return new JSONObject().put("allowed", allowed(c)).put("connected", connected).put("paused", InboxJob.prefs(c).getBoolean(PAUSED, false))
                .put("apps", apps(c).size()).put("notif", InboxJob.allowed(c)).put("maker", Build.MANUFACTURER.toLowerCase(Locale.ROOT))
                .put("stats", new JSONObject(InboxJob.prefs(c).getString(STATS, "{}"))).toString();
        } catch (JSONException e) { return "{}"; }
    }

    // Some phones drop the listener after an update or a clean-up; this asks for it back.
    static void wake(Context c) {
        if (allowed(c) && !connected) try { requestRebind(new ComponentName(c, PayListener.class)); } catch (Exception ignored) {}
    }

    // Once per message, also after it was dealt with: apps update one notification, and
    // everything still on the shade is read again when the listener comes back.
    static boolean fresh(Context c, String pkg, String text, long at) throws JSONException {
        String key = Integer.toHexString((pkg + '|' + text).hashCode());
        JSONArray a = new JSONArray(InboxJob.prefs(c).getString(SEEN, "[]")), out = new JSONArray();
        for (int i = 0; i < a.length(); i++) {
            JSONArray o = a.getJSONArray(i);
            if (o.getString(0).equals(key) && Math.abs(at - o.getLong(1)) < SAME_MS) return false;
        }
        for (int i = Math.max(0, a.length() - 99); i < a.length(); i++) out.put(a.get(i));
        InboxJob.prefs(c).edit().putString(SEEN, out.put(new JSONArray().put(key).put(at)).toString()).apply();
        return true;
    }

    static synchronized boolean keep(Context c, String pkg, String name, String text, long at) {
        try {
            if (!fresh(c, pkg, text, at)) return false;
            JSONArray q = new JSONArray(queue(c)), out = new JSONArray();
            for (int i = Math.max(0, q.length() - MAX + 1); i < q.length(); i++) out.put(q.get(i));
            out.put(new JSONObject().put("id", UUID.randomUUID().toString()).put("app", pkg).put("name", name).put("text", text).put("at", at));
            JSONObject all = new JSONObject(InboxJob.prefs(c).getString(STATS, "{}")), mine = all.optJSONObject(pkg);
            if (!pkg.equals(TEST)) all.put(pkg, new JSONObject().put("n", (mine == null ? 0 : mine.optInt("n")) + 1).put("last", at));
            InboxJob.prefs(c).edit().putString(QUEUE, out.toString()).putString(STATS, all.toString()).apply();
            return true;
        } catch (JSONException e) { return false; }
    }

    private static String words(Bundle b, String key) { CharSequence s = b.getCharSequence(key); return s == null ? "" : s.toString().trim(); }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        read(sbn);
    }

    @Override
    public void onListenerConnected() {
        connected = true;
        try { for (StatusBarNotification n : getActiveNotifications()) read(n); } catch (Exception ignored) {}
    }

    @Override
    public void onListenerDisconnected() { connected = false; }

    private void read(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        // The page's own test goes the whole way round and nowhere else.
        boolean test = pkg.equals(getPackageName()) && TEST.equals(sbn.getTag());
        if (!test && (!apps(this).contains(pkg) || InboxJob.prefs(this).getBoolean(PAUSED, false))) return;
        Notification n = sbn.getNotification();
        if (n == null || n.extras == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        String title = words(n.extras, Notification.EXTRA_TITLE), body = words(n.extras, Notification.EXTRA_BIG_TEXT);
        if (body.isEmpty()) body = words(n.extras, Notification.EXTRA_TEXT);
        String text = (title.isEmpty() ? body : title + "\n" + body).trim();
        if (text.length() > 1000) text = text.substring(0, 1000);
        if (!looksPaid(text)) return;
        if (test) {
            if (keep(this, TEST, "Test", text, sbn.getPostTime())) MainActivity.tell("pay");
            cancelNotification(sbn.getKey());
            return;
        }
        String name = pkg;
        try { name = String.valueOf(getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0))); }
        catch (PackageManager.NameNotFoundException ignored) {}
        if (!keep(this, pkg, name, text, sbn.getPostTime())) return;
        // With the app open it is already on screen.
        if (!MainActivity.tell("pay") && InboxJob.allowed(this))
            InboxJob.show(this, "Add this payment?", body.isEmpty() ? text : body, "/?go=found", "pay");
    }
}
