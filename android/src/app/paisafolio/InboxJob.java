package app.paisafolio;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.SecureRandom;

// Notifications. With Firebase (PushService) they arrive instantly; without it (no
// Play services, or a build without Firebase settings) the app collects the messages
// the server queued for this install every 30 minutes and whenever it opens.
public class InboxJob extends JobService {
    static final int JOB = 7;
    static final String CHANNEL = "paisafolio";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("pf", Context.MODE_PRIVATE); }

    static String fcmToken(Context c) { return prefs(c).getString("fcmToken", null); }

    static void setFcmToken(Context c, String t) {
        if (t == null || t.equals(fcmToken(c))) return;
        prefs(c).edit().putString("fcmToken", t).apply();
        if (on(c)) setOn(c, true);
    }

    // The Firebase token, or else a 256-bit secret that identifies this install to the server.
    static String token(Context c) {
        String f = fcmToken(c);
        if (f != null) return f;
        String t = prefs(c).getString("pushToken", null);
        if (t == null) {
            byte[] b = new byte[32];
            new SecureRandom().nextBytes(b);
            t = Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
            prefs(c).edit().putString("pushToken", t).apply();
        }
        return t;
    }

    static boolean on(Context c) { return prefs(c).getBoolean("push", false); }

    static void setOn(Context c, boolean on) {
        prefs(c).edit().putBoolean("push", on).apply();
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (!on || fcmToken(c) != null) { js.cancel(JOB); return; }
        js.schedule(new JobInfo.Builder(JOB, new ComponentName(c, InboxJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(30 * 60 * 1000L)
            .setPersisted(true)
            .build());
    }

    static boolean allowed(Context c) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        return c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    static void checkAsync(Context c) {
        if (!on(c)) return;
        final Context app = c.getApplicationContext();
        new Thread(() -> check(app)).start();
    }

    static synchronized void check(Context c) {
        if (!on(c) || fcmToken(c) != null) return;
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(MainActivity.HOME + "api/push").openConnection();
            h.setConnectTimeout(15000);
            h.setReadTimeout(15000);
            h.setRequestProperty("X-Device", token(c));
            int code = h.getResponseCode();
            if (code == 410) { setOn(c, false); return; }
            if (code != 200) return;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = h.getInputStream()) {
                byte[] buf = new byte[4096];
                for (int n; (n = in.read(buf)) > 0 && out.size() < 200000; ) out.write(buf, 0, n);
            }
            JSONArray list = new JSONObject(out.toString("UTF-8")).optJSONArray("messages");
            if (list == null || !allowed(c)) return;
            for (int i = 0; i < list.length(); i++) {
                JSONObject m = list.getJSONObject(i);
                show(c, m.optString("title"), m.optString("body"), m.optString("url", "/"), m.optString("tag"));
            }
        } catch (Exception ignored) {
        } finally {
            if (h != null) h.disconnect();
        }
    }

    static void show(Context c, String title, String body, String url, String tag) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Reminders and summaries", NotificationManager.IMPORTANCE_DEFAULT));
        // Only paths inside the app; anything else opens Home.
        String path = url != null && url.startsWith("/") && !url.startsWith("//") ? url.substring(1) : "";
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(MainActivity.HOME + path), c, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        String key = tag == null || tag.isEmpty() ? String.valueOf(System.nanoTime()) : tag;
        PendingIntent pi = PendingIntent.getActivity(c, key.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_notif)
            .setColor(0xFFF5A524)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build();
        nm.notify(key, 1, n);
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        new Thread(() -> { check(getApplicationContext()); jobFinished(p, false); }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) { return true; }
}
