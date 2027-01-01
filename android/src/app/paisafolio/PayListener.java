package app.paisafolio;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Bundle;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

// Payment messages from the apps the person ticked. Everything else is ignored unread, and
// what is kept stays in this app's private storage until the page has dealt with it.
public class PayListener extends NotificationListenerService {
    static final String APPS = "payApps", QUEUE = "payQueue";
    static final int MAX = 60;
    static final long SAME_MS = 10 * 60 * 1000L;

    // The page reads messages properly; this only keeps out what is clearly not a payment.
    static final Pattern SUM = Pattern.compile("(\\b(rs|npr)\\b\\.?|रु\\.?)\\s*\\d|\\d\\s*(npr|rs)\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern PAID = Pattern.compile("\\b(paid|debited|credited|spent|sent|received|transferred|withdrawn|withdrawal|deposited|purchased?|payment|deducted|recharged?|top ?up|refund(ed)?|loaded)\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern NOT = Pattern.compile("\\b(otp|verification code|one.time)\\b", Pattern.CASE_INSENSITIVE);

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

    // False when the same words arrived a moment ago: apps often update one notification.
    static synchronized boolean keep(Context c, String pkg, String name, String text, long at) {
        try {
            JSONArray q = new JSONArray(queue(c)), out = new JSONArray();
            for (int i = 0; i < q.length(); i++) {
                JSONObject o = q.getJSONObject(i);
                if (o.getString("app").equals(pkg) && o.getString("text").equals(text) && Math.abs(at - o.getLong("at")) < SAME_MS) return false;
            }
            for (int i = Math.max(0, q.length() - MAX + 1); i < q.length(); i++) out.put(q.get(i));
            out.put(new JSONObject().put("id", UUID.randomUUID().toString()).put("app", pkg).put("name", name).put("text", text).put("at", at));
            InboxJob.prefs(c).edit().putString(QUEUE, out.toString()).apply();
            return true;
        } catch (JSONException e) { return false; }
    }

    private static String words(Bundle b, String key) { CharSequence s = b.getCharSequence(key); return s == null ? "" : s.toString().trim(); }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        String pkg = sbn.getPackageName();
        if (!apps(this).contains(pkg)) return;
        Notification n = sbn.getNotification();
        if (n == null || n.extras == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        String title = words(n.extras, Notification.EXTRA_TITLE), body = words(n.extras, Notification.EXTRA_BIG_TEXT);
        if (body.isEmpty()) body = words(n.extras, Notification.EXTRA_TEXT);
        String text = (title.isEmpty() ? body : title + "\n" + body).trim();
        if (text.length() > 1000) text = text.substring(0, 1000);
        if (!looksPaid(text)) return;
        String name = pkg;
        try { name = String.valueOf(getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0))); }
        catch (PackageManager.NameNotFoundException ignored) {}
        if (keep(this, pkg, name, text, sbn.getPostTime()) && InboxJob.allowed(this))
            InboxJob.show(this, "Add this payment?", body.isEmpty() ? text : body, "/?go=found", "pay");
    }
}
