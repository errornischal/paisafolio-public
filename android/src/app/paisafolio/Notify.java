package app.paisafolio;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.VibrationEffect;
import android.os.Vibrator;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;

// How each kind of notification looks and sounds. The page writes the choices:
//   { all:{level,sound,vibe}, kinds:{bills:{…}}, hide, quiet:{on,from,to}, until }
// Android fixes a channel's sound once it exists, so each choice gets a channel of its own.
public class Notify extends BroadcastReceiver {
    static final String[][] KINDS = {
        { "pay", "Payments to add" }, { "bills", "Bills and recurring" }, { "debts", "Debts" }, { "circle", "Circle" },
        { "remind", "Evening reminder" }, { "habits", "Habits" }, { "daily", "Daily summary" }, { "weekly", "Weekly summary" },
        { "monthly", "Monthly report" }, { "goals", "Goals" }, { "market", "Big moves" }, { "news", "Announcements" },
    };
    static final String SILENT = "pf_silent", LATER = "app.paisafolio.LATER", AGAIN = "app.paisafolio.AGAIN";

    static JSONObject style(Context c) {
        try { return new JSONObject(InboxJob.prefs(c).getString("notify", "{}")); } catch (JSONException e) { return new JSONObject(); }
    }

    static void setStyle(Context c, String json) {
        try { InboxJob.prefs(c).edit().putString("notify", new JSONObject(json).toString()).apply(); } catch (JSONException e) { return; }
        channels(c);
    }

    // The server tags each message: bill-…, debt-…, circle:…, daily and so on.
    static String kindOf(String tag) {
        String t = tag == null ? "" : tag;
        if (t.startsWith("bill-")) return "bills";
        if (t.startsWith("debt-")) return "debts";
        if (t.startsWith("goal-")) return "goals";
        if (t.startsWith("circle:") || t.startsWith("shared:")) return "circle";
        for (String[] k : KINDS) if (k[0].equals(t)) return t;
        return "news";
    }

    // One choice: this kind's own, or the one for all.
    static String pick(JSONObject style, String kind, String what, String or) {
        JSONObject kinds = style.optJSONObject("kinds"), own = kinds == null ? null : kinds.optJSONObject(kind), all = style.optJSONObject("all");
        String v = own == null ? "" : own.optString(what);
        if (v.isEmpty() && all != null) v = all.optString(what);
        return v.isEmpty() ? or : v;
    }

    static Uri sound(Context c, String s) {
        int raw = s.equals("coin") ? R.raw.pf_coin : s.equals("bell") ? R.raw.pf_bell : s.equals("chime") ? R.raw.pf_chime
            : s.equals("drop") ? R.raw.pf_drop : s.equals("peak") ? R.raw.pf_peak : 0;
        // By name: a number could point elsewhere after an update, and the channel keeps it.
        if (raw != 0) return Uri.parse("android.resource://" + c.getPackageName() + "/raw/" + c.getResources().getResourceEntryName(raw));
        if (s.equals("none")) return null;
        return s.startsWith("content:") ? Uri.parse(s) : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    }

    static long[] pattern(String v) {
        return v.equals("short") ? new long[]{ 0, 120 } : v.equals("double") ? new long[]{ 0, 90, 90, 90 } : v.equals("long") ? new long[]{ 0, 550 } : null;
    }

    static final AudioAttributes AS_NOTIFICATION = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();

    static String id(JSONObject style, String kind) {
        return "pf_" + kind + "_" + Integer.toHexString((pick(style, kind, "level", "normal") + "|" + pick(style, kind, "sound", "default") + "|" + pick(style, kind, "vibe", "default")).hashCode());
    }

    // Makes the channels for the current choices and clears the ones before them.
    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        JSONObject style = style(c);
        for (String[] k : KINDS) {
            String id = id(style, k[0]), level = pick(style, k[0], "level", "normal"), vibe = pick(style, k[0], "vibe", "default");
            for (NotificationChannel old : nm.getNotificationChannels())
                if (old.getId().startsWith("pf_" + k[0] + "_") && !old.getId().equals(id)) nm.deleteNotificationChannel(old.getId());
            NotificationChannel ch = new NotificationChannel(id, k[1], level.equals("quiet") ? NotificationManager.IMPORTANCE_LOW
                : level.equals("high") ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_DEFAULT);
            ch.setSound(sound(c, pick(style, k[0], "sound", "default")), AS_NOTIFICATION);
            ch.enableVibration(!vibe.equals("off"));
            if (pattern(vibe) != null) ch.setVibrationPattern(pattern(vibe));
            nm.createNotificationChannel(ch);
        }
        nm.createNotificationChannel(new NotificationChannel(SILENT, "During quiet hours", NotificationManager.IMPORTANCE_LOW));
        nm.deleteNotificationChannel("paisafolio");
    }

    static boolean quietNow(JSONObject style) {
        JSONObject q = style.optJSONObject("quiet");
        if (q == null || !q.optBoolean("on")) return false;
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY), from = q.optInt("from", 22), to = q.optInt("to", 7);
        return from <= to ? h >= from && h < to : h >= from || h < to;
    }

    static void show(Context c, String title, String body, String url, String tag) {
        JSONObject style = style(c);
        boolean test = PayListener.TEST.equals(tag);
        if (!test && (System.currentTimeMillis() < style.optLong("until") || style.optBoolean("off_" + kindOf(tag)))) return;
        channels(c);
        post(c, style, kindOf(tag), test || quietNow(style), title, body, url, tag);
    }

    static void post(Context c, JSONObject style, String kind, boolean silent, String title, String body, String url, String tag) {
        // Only paths inside the app; anything else opens Home.
        String path = url != null && url.startsWith("/") && !url.startsWith("//") ? url.substring(1) : "";
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(MainActivity.HOME + path), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        String key = tag == null || tag.isEmpty() ? String.valueOf(System.nanoTime()) : tag;
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        boolean hide = style.optBoolean("hide");
        Notification.Builder b = base(c, silent ? SILENT : id(style, kind), title, body)
            .setContentIntent(PendingIntent.getActivity(c, key.hashCode(), open, flags))
            .setVisibility(hide ? Notification.VISIBILITY_PRIVATE : Notification.VISIBILITY_PUBLIC);
        if (hide) b.setPublicVersion(base(c, silent ? SILENT : id(style, kind), "Paisafolio", "Unlock to read").build());
        if (kind.equals("bills") || kind.equals("debts") || kind.equals("remind") || kind.equals("habits")) {
            Intent later = new Intent(LATER, null, c, Notify.class).putExtra("title", title).putExtra("body", body).putExtra("url", url).putExtra("tag", key);
            b.addAction(new Notification.Action.Builder(null, "Remind me in 1 hour", PendingIntent.getBroadcast(c, key.hashCode(), later, flags)).build());
        }
        c.getSystemService(NotificationManager.class).notify(key, 1, b.build());
    }

    private static Notification.Builder base(Context c, String channel, String title, String body) {
        return new Notification.Builder(c, channel).setSmallIcon(R.drawable.ic_notif).setColor(0xFFF5A524)
            .setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true);
    }

    // "Remind me in 1 hour": take it off the shade, and bring it back.
    @Override
    public void onReceive(Context c, Intent in) {
        String tag = in.getStringExtra("tag");
        if (tag == null) return;
        if (AGAIN.equals(in.getAction())) { show(c, in.getStringExtra("title"), in.getStringExtra("body"), in.getStringExtra("url"), tag); return; }
        if (!LATER.equals(in.getAction())) return;
        c.getSystemService(NotificationManager.class).cancel(tag, 1);
        Intent again = new Intent(AGAIN, null, c, Notify.class).putExtras(in);
        c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + AlarmManager.INTERVAL_HOUR,
            PendingIntent.getBroadcast(c, tag.hashCode(), again, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    static Ringtone playing;

    // Hear and feel a choice before keeping it.
    static synchronized void preview(Context c, String sound, String vibe) {
        if (playing != null) { playing.stop(); playing = null; }
        Uri u = sound == null || sound.isEmpty() ? null : sound(c, sound);
        if (u != null) {
            playing = RingtoneManager.getRingtone(c, u);
            if (playing != null) { playing.setAudioAttributes(AS_NOTIFICATION); playing.play(); }
        }
        long[] p = vibe == null || vibe.isEmpty() ? null : pattern(vibe.equals("default") ? "short" : vibe);
        if (p != null) c.getSystemService(Vibrator.class).vibrate(VibrationEffect.createWaveform(p, -1));
    }
}
