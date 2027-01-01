package app.paisafolio;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.accounts.OperationCanceledException;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.provider.OpenableColumns;
import android.database.Cursor;
import android.media.RingtoneManager;
import android.content.Context;
import android.content.IntentFilter;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ClipDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.animation.AccelerateInterpolator;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.PathInterpolator;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;

// The Paisafolio web app in a full-screen WebView, with native splash, lock and bars.
public class MainActivity extends Activity {
    static final String HOME = "https://paisafolio.vercel.app/";
    static final String HOST = "paisafolio.vercel.app";
    // The JS bridge answers only while the main frame is the app itself.
    volatile boolean trusted = false;
    volatile boolean edge = false;          // the page draws behind the system bars itself
    volatile String safe = "";             // their height for the page, "top,bottom" in CSS pixels
    int barColor;
    static final int PICK_FILE = 1, PICK_ACCOUNT = 2, ASK_NOTIF = 3, ASK_APPS = 4, PICK_SOUND = 5, PICK_AUDIO = 6;
    static WeakReference<MainActivity> front = new WeakReference<>(null);
    volatile String payList = null;

    // True when the page was on screen to hear it.
    static boolean tell(String what) {
        MainActivity a = front.get();
        if (a == null || a.web == null) return false;
        a.runOnUiThread(() -> a.web.evaluateJavascript("window.pfNative&&pfNative('" + what + "')", null));
        return true;
    }

    static final long MIN_SPLASH_MS = 1100;

    WebView web;
    FrameLayout root;
    View splash, offline;
    ValueCallback<Uri[]> pending;
    SharedPreferences prefs;
    CancellationSignal bioCancel;
    boolean ready, light;
    long started;
    String gsiClient;
    ValueAnimator loader;
    View splashCol;
    boolean checkpoint;
    int cpTries;
    long updateId = -1;
    BroadcastReceiver updateRx;

    // Exports build a blob link and click it; WebView can't download blobs, so hand them to Java.
    static final String DOWNLOAD_HOOK =
        "(function(){if(window.__pfDl)return;window.__pfDl=1;" +
        "function isBlob(a){var h=a.href||'';return a.download&&(h.indexOf('blob:')===0||h.indexOf('data:')===0);}" +
        "function send(a){var n=a.download;fetch(a.href).then(function(r){return r.blob();}).then(function(b){" +
        "var fr=new FileReader();fr.onload=function(){PaisafolioAndroid.save(fr.result,n);};fr.readAsDataURL(b);});}" +
        "var oc=HTMLAnchorElement.prototype.click;" +
        "HTMLAnchorElement.prototype.click=function(){if(isBlob(this)){send(this);return;}return oc.call(this);};" +
        "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');" +
        "if(a&&isBlob(a)){e.preventDefault();send(a);}},true);})();";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        started = SystemClock.uptimeMillis();
        prefs = getSharedPreferences("pf", MODE_PRIVATE);
        light = prefs.getBoolean("light", false);
        applyHideRecents(prefs.getBoolean("secure", false));

        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        watchInsets(root);
        applyBars(prefs.getInt("bg", light ? 0xFFF4F6F9 : 0xFF0B0D12), light);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setUserAgentString(s.getUserAgentString() + " PaisafolioAndroid/" + BuildConfig.VERSION_NAME);
        web.addJavascriptInterface(new Bridge(), "PaisafolioAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                String host = u.getHost() == null ? "" : u.getHost();
                // The app and its sign-in backend stay inside; everything else opens in the browser.
                if (HOST.equals(host) || host.endsWith(".supabase.co")) return false;
                openExternal(u);
                return true;
            }

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                trust(url);
                // Only the app itself asks for the space behind the bars; other pages stay clear of them.
                String path = Uri.parse(url == null ? "" : url).getPath();
                if (edge && !(trusted && (path == null || path.length() < 2))) setEdge(false);
            }

            // Also fires on redirects and in-page navigation, with the committed URL.
            @Override
            public void doUpdateVisitedHistory(WebView v, String url, boolean reload) { trust(url); }

            @Override
            public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript(DOWNLOAD_HOOK, null);
                checkForCheckpoint(v);
                // The page calls ready() once it has painted; this only covers a page that never does.
                root.postDelayed(MainActivity.this::markReady, 8000);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) { showOffline(); markReady(); }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (pending != null) pending.onReceiveValue(null);
                pending = cb;
                try {
                    startActivityForResult(p.createIntent(), PICK_FILE);
                } catch (ActivityNotFoundException e) {
                    pending = null;
                    return false;
                }
                return true;
            }
        });

        setupSplash();
        root.postDelayed(this::markReady, 12000);

        Uri start = target(getIntent());
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(start != null && HOST.equals(start.getHost()) ? start.toString() : HOME);
    }

    // The system splash (Android 12+) shows only the background; this overlay plays the intro:
    // the P lands, the chart swoosh draws on, the wordmark rises letter by letter, then a thin
    // line under it keeps moving until the page is ready.
    void setupSplash() {
        if (Build.VERSION.SDK_INT >= 31) getSplashScreen().setOnExitAnimationListener(sv -> sv.remove());
        final boolean motion = ValueAnimator.areAnimatorsEnabled();
        final PathInterpolator out = new PathInterpolator(0.16f, 1f, 0.3f, 1f);
        int bg = light ? 0xFFF4F6F9 : 0xFF0B0D12, ink = light ? 0xFF10141C : 0xFFEEF0F4;
        FrameLayout ov = new FrameLayout(this);
        ov.setBackgroundColor(bg);
        ov.setClickable(true);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);

        FrameLayout mark = new FrameLayout(this);
        ImageView p = new ImageView(this);
        p.setImageResource(R.drawable.logo_p);
        mark.addView(p, new FrameLayout.LayoutParams(-1, -1));
        ImageView w = new ImageView(this);
        Drawable wd = getDrawable(R.drawable.logo_w).mutate();
        if (light) wd.setTint(ink);
        final ClipDrawable wipe = new ClipDrawable(wd, Gravity.START, ClipDrawable.HORIZONTAL);
        w.setImageDrawable(wipe);
        mark.addView(w, new FrameLayout.LayoutParams(-1, -1));
        col.addView(mark, new LinearLayout.LayoutParams(dp(96), dp(96)));

        LinearLayout word = new LinearLayout(this);
        word.setOrientation(LinearLayout.HORIZONTAL);
        Typeface tf = brandFont();
        String name = "Paisafolio";
        TextView[] letters = new TextView[name.length()];
        for (int k = 0; k < name.length(); k++) {
            TextView t = new TextView(this);
            t.setText(String.valueOf(name.charAt(k)));
            t.setTextSize(27);
            t.setTypeface(tf);
            t.setIncludeFontPadding(false);
            t.setTextColor(ink);
            word.addView(t);
            letters[k] = t;
        }
        LinearLayout.LayoutParams wl = new LinearLayout.LayoutParams(-2, -2);
        wl.topMargin = dp(18);
        col.addView(word, wl);

        // Loading line: a faint track with a short accent segment gliding across it.
        FrameLayout track = new FrameLayout(this);
        GradientDrawable tr = new GradientDrawable();
        tr.setColor(light ? 0x1A10131A : 0x1FFFFFFF);
        tr.setCornerRadius(dp(2));
        track.setBackground(tr);
        track.setClipToOutline(true);
        View seg = new View(this);
        GradientDrawable sg = new GradientDrawable();
        sg.setColor(0xFFF6A421);
        sg.setCornerRadius(dp(2));
        seg.setBackground(sg);
        track.addView(seg, new FrameLayout.LayoutParams(dp(22), -1));
        LinearLayout.LayoutParams tl = new LinearLayout.LayoutParams(dp(64), dp(3));
        tl.topMargin = dp(22);
        col.addView(track, tl);

        ov.addView(col, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
        root.addView(ov, new FrameLayout.LayoutParams(-1, -1));
        splash = ov;
        splashCol = col;

        if (!motion) { wipe.setLevel(10000); track.setAlpha(.6f); seg.setTranslationX(dp(21)); return; }

        p.setAlpha(0f); p.setScaleX(.72f); p.setScaleY(.72f); p.setRotation(-10f);
        p.animate().alpha(1f).scaleX(1f).scaleY(1f).rotation(0f).setDuration(560).setInterpolator(out).start();

        ValueAnimator draw = ValueAnimator.ofInt(0, 10000);
        draw.setStartDelay(240);
        draw.setDuration(640);
        draw.setInterpolator(new PathInterpolator(0.65f, 0f, 0.35f, 1f));
        draw.addUpdateListener(a -> wipe.setLevel((int) a.getAnimatedValue()));
        draw.start();

        for (int k = 0; k < letters.length; k++) {
            TextView t = letters[k];
            t.setAlpha(0f); t.setTranslationY(dp(12));
            t.animate().alpha(1f).translationY(0).setStartDelay(380 + k * 34L).setDuration(460).setInterpolator(out).start();
        }

        track.setAlpha(0f);
        track.animate().alpha(1f).setStartDelay(900).setDuration(260).start();
        loader = ValueAnimator.ofFloat(-dp(22), dp(64));
        loader.setStartDelay(900);
        loader.setDuration(1150);
        loader.setRepeatCount(ValueAnimator.INFINITE);
        loader.setInterpolator(new PathInterpolator(0.65f, 0f, 0.35f, 1f));
        loader.addUpdateListener(a -> seg.setTranslationX((float) a.getAnimatedValue()));
        loader.start();
    }

    // The wordmark follows the typeface picked in Settings (sent by the page); Anek by default.
    Typeface brandFont() {
        String id = prefs.getString("font", "anek");
        int res;
        switch (id) {
            case "inter": res = R.font.pf_inter; break;
            case "plex": res = R.font.pf_plex; break;
            case "grotesk": res = R.font.pf_grotesk; break;
            case "mono": res = R.font.pf_mono; break;
            case "system": return Typeface.create("sans-serif", Typeface.BOLD);
            case "poppins": res = R.font.pf_poppins; break;
            default: res = R.font.pf_anek;
        }
        try { return getResources().getFont(res); }
        catch (Exception e) { return Typeface.create("sans-serif", Typeface.BOLD); }
    }

    void markReady() {
        if (ready || checkpoint) return;
        long wait = started + MIN_SPLASH_MS - SystemClock.uptimeMillis();
        if (wait > 0) { root.postDelayed(this::markReady, wait); return; }
        ready = true;
        if (splash != null) {
            final View s = splash;
            splash = null;
            if (loader != null) loader.cancel();
            splashCol.animate().translationY(-dp(14)).alpha(0f).setDuration(300)
                .setInterpolator(new AccelerateInterpolator(1.5f)).start();
            s.animate().alpha(0f).setStartDelay(110).setDuration(360)
                .setInterpolator(new DecelerateInterpolator()).withEndAction(() -> root.removeView(s)).start();
        }
        root.postDelayed(this::maybeAskNotif, 900);
    }

    // First start: ask for notification permission once (Android 13+), after the splash
    // and any fingerprint lock. The page turns notifications on when the answer comes back.
    void maybeAskNotif() {
        if (Build.VERSION.SDK_INT < 33 || prefs.getBoolean("askedNotif", false) || InboxJob.allowed(this)) return;
        if (bioCancel != null || isFinishing()) { root.postDelayed(this::maybeAskNotif, 1500); return; }
        prefs.edit().putBoolean("askedNotif", true).apply();
        requestPermissions(new String[]{ android.Manifest.permission.POST_NOTIFICATIONS }, ASK_NOTIF);
    }

    // Vercel's bot check sometimes stops the WebView. Keep the splash up while it solves itself,
    // reload twice if it doesn't, then explain and offer the browser.
    void checkForCheckpoint(WebView v) {
        v.evaluateJavascript("(document.title||'')+'|'+(document.querySelector('link[href*=\"styles.css\"]')?1:0)", r -> {
            String t = r == null ? "" : r;
            boolean cp = t.contains("Security Checkpoint") || t.contains("Vercel Security") || t.contains("Failed to verify");
            if (!cp) { checkpoint = false; return; }
            checkpoint = true;
            final int attempt = ++cpTries;
            root.postDelayed(() -> {
                if (!checkpoint || attempt != cpTries) return;
                if (cpTries < 3) web.loadUrl(HOME);
                else {
                    checkpoint = false;
                    showProblem("Couldn't reach Paisafolio", "A security check didn't finish. This is usually brief. Try again, or open Paisafolio in your browser.", true);
                    markReady();
                }
            }, attempt == 1 ? 7000 : 4000);
        });
    }

    void showOffline() {
        showProblem("You're offline", "Paisafolio needs the internet the first time it opens. After that it works offline too.", false);
    }

    // A full-screen message with Try again (and optionally Open in browser).
    void showProblem(String title, String msg, boolean browser) {
        if (offline != null) return;
        int ink = light ? 0xFF14171F : 0xFFF2F2F2, sub = light ? 0xFF5B6270 : 0xFF9A9A9A;
        Typeface tf = brandFont();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(32), 0, dp(32), 0);
        box.setBackgroundColor(light ? 0xFFF4F6F9 : 0xFF0B0D12);
        box.setClickable(true);
        FrameLayout mark = new FrameLayout(this);
        ImageView lp1 = new ImageView(this);
        lp1.setImageResource(R.drawable.logo_p);
        mark.addView(lp1, new FrameLayout.LayoutParams(-1, -1));
        ImageView lw = new ImageView(this);
        Drawable wd = getDrawable(R.drawable.logo_w).mutate();
        if (light) wd.setTint(ink);
        lw.setImageDrawable(wd);
        mark.addView(lw, new FrameLayout.LayoutParams(-1, -1));
        box.addView(mark, new LinearLayout.LayoutParams(dp(80), dp(80)));
        TextView t = new TextView(this);
        t.setText(title);
        t.setTextColor(ink);
        t.setTextSize(20);
        t.setTypeface(tf);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(14), 0, dp(6));
        box.addView(t);
        TextView m = new TextView(this);
        m.setText(msg);
        m.setTextColor(sub);
        m.setTextSize(14);
        m.setGravity(Gravity.CENTER);
        m.setLineSpacing(0, 1.25f);
        box.addView(m);
        TextView retry = pill("Try again", 0xFFF5A623, 0xFF1A1205, tf);
        retry.setOnClickListener(v -> { root.removeView(offline); offline = null; cpTries = 0; web.loadUrl(HOME); });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(200), dp(48));
        lp.topMargin = dp(24);
        box.addView(retry, lp);
        if (browser) {
            TextView ob = pill("Open in browser", 0, ink, tf);
            ob.setOnClickListener(v -> openExternal(Uri.parse(HOME)));
            LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(dp(200), dp(44));
            bp.topMargin = dp(8);
            box.addView(ob, bp);
        }
        offline = box;
        root.addView(box, new FrameLayout.LayoutParams(-1, -1));
    }

    TextView pill(String label, int fill, int color, Typeface tf) {
        TextView b = new TextView(this);
        b.setText(label);
        b.setTextColor(color);
        b.setTextSize(15);
        b.setTypeface(tf);
        b.setGravity(Gravity.CENTER);
        if (fill != 0) {
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(fill);
            bg.setCornerRadius(dp(14));
            b.setBackground(bg);
        }
        return b;
    }

    // Downloads the latest APK from the site, then hands it to Android's installer.
    // Android itself refuses an APK that isn't signed with the same key as this app.
    void downloadUpdate() {
        if (updateId != -1) { toast("The update is already downloading"); return; }
        DownloadManager dm = getSystemService(DownloadManager.class);
        File f = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Paisafolio-update.apk");
        if (f.exists()) f.delete();
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(HOME + "Paisafolio.apk?u=" + System.currentTimeMillis()))
            .setTitle("Paisafolio update")
            .setMimeType("application/vnd.android.package-archive")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
            .setDestinationUri(Uri.fromFile(f));
        updateId = dm.enqueue(r);
        toast("Downloading the update…");
        if (updateRx == null) {
            updateRx = new BroadcastReceiver() {
                @Override
                public void onReceive(Context c, Intent i) {
                    long id = i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                    if (id != updateId) return;
                    updateId = -1;
                    Uri apk = dm.getUriForDownloadedFile(id);
                    if (apk == null) { toast("The update didn't download. Try again."); return; }
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(apk, "application/vnd.android.package-archive")
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
                    } catch (Exception e) { toast("Couldn't open the installer"); }
                }
            };
            IntentFilter flt = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(updateRx, flt, Context.RECEIVER_EXPORTED);
            else registerReceiver(updateRx, flt);
        }
    }

    @Override
    protected void onDestroy() {
        if (updateRx != null) { try { unregisterReceiver(updateRx); } catch (Exception ignored) {} updateRx = null; }
        super.onDestroy();
    }

    // Keeps the page clear of the system bars and keyboard. In edge mode the page gets the bars'
    // height instead and pads itself, so its own background runs behind them.
    void watchInsets(View v0) {
        v0.setOnApplyWindowInsetsListener((v, in) -> {
            int l, t, r, b, key = 0;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                key = in.getInsets(WindowInsets.Type.ime()).bottom;
                l = bars.left; t = bars.top; r = bars.right; b = bars.bottom;
            } else {
                l = in.getSystemWindowInsetLeft(); t = in.getSystemWindowInsetTop();
                r = in.getSystemWindowInsetRight(); b = in.getSystemWindowInsetBottom();
            }
            boolean typing = key > b;
            float d = getResources().getDisplayMetrics().density;
            String now = Math.round(t / d) + "," + (typing ? 0 : Math.round(b / d));
            boolean changed = !now.equals(safe);
            safe = now;
            if (edge && changed) web.evaluateJavascript("window.pfInsets&&pfInsets('" + now + "')", null);
            FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) web.getLayoutParams();
            int top = edge ? 0 : t, bottom = typing ? key : edge ? 0 : b;
            if (p.leftMargin != l || p.topMargin != top || p.rightMargin != r || p.bottomMargin != bottom) {
                p.setMargins(l, top, r, bottom);
                web.setLayoutParams(p);
            }
            return in;
        });
    }
    void setEdge(boolean on) {
        edge = on;
        applyBars(barColor, light);
        root.requestApplyInsets();
    }

    // Bars take the page's background; icons go dark on the light theme.
    @SuppressWarnings("deprecation")
    void applyBars(int color, boolean isLight) {
        light = isLight;
        barColor = color;
        root.setBackgroundColor(color);
        web.setBackgroundColor(color);
        Window w = getWindow();
        w.setStatusBarColor(edge ? Color.TRANSPARENT : color);
        w.setNavigationBarColor(edge ? Color.TRANSPARENT : color);
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ic = w.getInsetsController();
            int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (ic != null) ic.setSystemBarsAppearance(isLight ? m : 0, m);
        } else {
            View d = w.getDecorView();
            int m = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int f = d.getSystemUiVisibility();
            d.setSystemUiVisibility(isLight ? (f | m) : (f & ~m));
        }
    }

    // A blank card in the app switcher. Android 13+ still allows screenshots; older needs FLAG_SECURE.
    void applyHideRecents(boolean on) {
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!on);
        else if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    // 0 ready, 1 nothing enrolled, 2 not available.
    @SuppressWarnings("deprecation")
    int bioStatus() {
        if (Build.VERSION.SDK_INT < 28) return 2;
        int r;
        if (Build.VERSION.SDK_INT >= 30) {
            r = getSystemService(BiometricManager.class).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK);
        } else if (Build.VERSION.SDK_INT == 29) {
            r = getSystemService(BiometricManager.class).canAuthenticate();
        } else {
            return getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT) ? 0 : 2;
        }
        if (r == BiometricManager.BIOMETRIC_SUCCESS) return 0;
        if (r == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) return 1;
        return 2;
    }

    void showBio(String title) {
        if (Build.VERSION.SDK_INT < 28) { bioResult(false, "unsupported"); return; }
        if (bioCancel != null) bioCancel.cancel();
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(this)
            .setTitle(title == null || title.isEmpty() ? "Unlock Paisafolio" : title)
            .setNegativeButton("Use PIN", getMainExecutor(), (d, w) -> bioResult(false, "cancel"));
        if (Build.VERSION.SDK_INT >= 29) b.setConfirmationRequired(false);
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK);
        bioCancel = new CancellationSignal();
        b.build().authenticate(bioCancel, getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { bioResult(true, ""); }

            @Override
            public void onAuthenticationError(int code, CharSequence msg) {
                bioResult(false, code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED
                    || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED ? "cancel" : String.valueOf(msg));
            }
        });
    }

    void bioResult(boolean ok, String msg) {
        bioCancel = null;
        web.evaluateJavascript("window.pfBioResult&&pfBioResult(" + ok + "," + JSONObject.quote(msg) + ")", null);
    }

    @SuppressWarnings("deprecation")
    void vibrate(String type, String level) {
        Vibrator v = getSystemService(Vibrator.class);
        if (v == null || !v.hasVibrator()) return;
        if ("error".equals(type)) { v.vibrate(VibrationEffect.createWaveform(new long[]{0, 28, 70, 28}, -1)); return; }
        if (Build.VERSION.SDK_INT >= 29) {
            int id = "success".equals(type) ? VibrationEffect.EFFECT_DOUBLE_CLICK
                : "light".equals(level) ? VibrationEffect.EFFECT_TICK
                : "strong".equals(level) ? VibrationEffect.EFFECT_HEAVY_CLICK : VibrationEffect.EFFECT_CLICK;
            v.vibrate(VibrationEffect.createPredefined(id));
        } else {
            v.vibrate(VibrationEffect.createOneShot("success".equals(type) ? 30 : 12, VibrationEffect.DEFAULT_AMPLITUDE));
        }
    }

    int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    void openExternal(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "No app can open this link", Toast.LENGTH_SHORT).show();
        }
    }

    // Where an intent leads: a link into the app, or text shared from another app.
    static Uri target(Intent in) {
        if (in == null) return null;
        String text = Intent.ACTION_SEND.equals(in.getAction()) ? in.getStringExtra(Intent.EXTRA_TEXT) : null;
        if (text == null) return in.getData();
        return Uri.parse(HOME).buildUpon().appendQueryParameter("go", "paste")
            .appendQueryParameter("text", text.substring(0, Math.min(text.length(), 2000))).build();
    }

    // Shortcuts and links: route inside the running app instead of reloading it.
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri u = target(intent);
        if (u == null || !HOST.equals(u.getHost())) return;
        String go = u.getQueryParameter("go");
        if (go != null && ready && offline == null) {
            web.evaluateJavascript("window.pfGo?pfGo(" + JSONObject.quote(go) + "," + JSONObject.quote(String.valueOf(u.getQueryParameter("text") == null ? "" : u.getQueryParameter("text"))) + "):location.assign("
                + JSONObject.quote(u.toString()) + ")", null);
        } else web.loadUrl(u.toString());
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == PICK_FILE && pending != null) {
            pending.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            pending = null;
            return;
        }
        if (req == PICK_SOUND) {
            Uri u = res == RESULT_OK && data != null ? data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI) : null;
            soundPicked(res != RESULT_OK ? "" : u == null ? "none" : u.toString(), u);
            return;
        }
        if (req == PICK_AUDIO) {
            final Uri from = res == RESULT_OK && data != null ? data.getData() : null;
            if (from == null) { soundPicked("", null); return; }
            new Thread(() -> { final Uri kept = keepSound(from); runOnUiThread(() -> soundPicked(kept == null ? "failed" : kept.toString(), kept)); }).start();
            return;
        }
        if (req == PICK_ACCOUNT) {
            String name = res == RESULT_OK && data != null ? data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME) : null;
            if (name == null || gsiClient == null) { gsiDone(null, "cancel"); return; }
            final AccountManager am = AccountManager.get(this);
            am.getAuthToken(new Account(name, "com.google"), "audience:server:client_id:" + gsiClient, null, this, f -> {
                try {
                    String tok = f.getResult().getString(AccountManager.KEY_AUTHTOKEN);
                    // ID tokens are cached; drop this one so the next sign-in gets a fresh token.
                    if (tok != null) am.invalidateAuthToken("com.google", tok);
                    gsiDone(tok, tok == null ? "error" : null);
                } catch (OperationCanceledException e) { gsiDone(null, "cancel"); }
                catch (Exception e) { gsiDone(null, "error"); }
            }, null);
            return;
        }
        super.onActivityResult(req, res, data);
    }

    // Answers window.__pfSound(value, name); "" when nothing was picked.
    void soundPicked(String value, Uri u) {
        String name = "";
        try { if (u != null) name = RingtoneManager.getRingtone(this, u).getTitle(this); } catch (Exception ignored) {}
        web.evaluateJavascript("window.__pfSound&&window.__pfSound(" + JSONObject.quote(value) + "," + JSONObject.quote(name) + ")", null);
    }

    // Copies an audio file to the phone's own notification sounds, where Android may play it.
    Uri keepSound(Uri from) {
        if (Build.VERSION.SDK_INT < 29) return null;
        Uri to = null;
        try (InputStream in = getContentResolver().openInputStream(from)) {
            String name = "Sound", type = getContentResolver().getType(from);
            try (Cursor q = getContentResolver().query(from, new String[]{ OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (q != null && q.moveToFirst() && q.getString(0) != null) name = q.getString(0);
            }
            if (in == null || type == null || !type.startsWith("audio/")) return null;
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, type);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, "Notifications/Paisafolio");
            v.put(MediaStore.Audio.AudioColumns.IS_NOTIFICATION, 1);
            to = getContentResolver().insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, v);
            if (to == null) return null;
            try (OutputStream out = getContentResolver().openOutputStream(to)) {
                byte[] buf = new byte[16384];
                int all = 0;
                for (int n; (n = in.read(buf)) > 0; out.write(buf, 0, n))
                    if ((all += n) > 5_000_000) throw new IOException("too big");
            }
            return to;
        } catch (Exception e) {
            if (to != null) try { getContentResolver().delete(to, null, null); } catch (Exception ignored) {}
            return null;
        }
    }

    // Open sheets push history, so Back closes them first; at the root the app goes to the background.
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (offline == null && web != null && web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        front.clear();
        web.evaluateJavascript("window.pfNative&&pfNative('pause')", null);
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        front = new WeakReference<>(this);
        PayListener.wake(this);
        web.evaluateJavascript("window.pfNative&&pfNative('resume')", null);
        InboxJob.checkAsync(this);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (req == ASK_APPS) loadPayApps();
        if (req == ASK_NOTIF) { notifAnswer(); web.evaluateJavascript("window.pfNative&&pfNative('notif')", null); }
    }

    void loadPayApps() {
        new Thread(() -> { payList = PayListener.list(this); runOnUiThread(() -> web.evaluateJavascript("window.pfNative&&pfNative('payapps')", null)); }).start();
    }

    void notifAnswer() {
        web.evaluateJavascript("window.__pfNotif&&window.__pfNotif(" + InboxJob.allowed(this) + ")", null);
    }

    // Google's own sign-in sheet (Credential Manager); the older account picker is the fallback.
    void googleSheet(String clientId) {
        GetCredentialRequest req = new GetCredentialRequest.Builder()
            .addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).build()).build();
        CredentialManager.create(this).getCredentialAsync(this, req, new CancellationSignal(), getMainExecutor(),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse r) {
                    Credential c = r.getCredential();
                    try {
                        if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                            gsiDone(GoogleIdTokenCredential.createFrom(((CustomCredential) c).getData()).getIdToken(), null);
                            return;
                        }
                    } catch (Exception ignored) {}
                    gsiDone(null, "error");
                }

                @Override
                public void onError(GetCredentialException e) {
                    if (e instanceof GetCredentialCancellationException) gsiDone(null, "cancel");
                    else accountPicker();
                }
            });
    }

    void accountPicker() {
        try {
            startActivityForResult(AccountManager.newChooseAccountIntent(null, null,
                new String[]{"com.google"}, null, null, null, null), PICK_ACCOUNT);
        } catch (Exception e) { gsiDone(null, "error"); }
    }

    void gsiDone(String tok, String err) {
        runOnUiThread(() -> web.evaluateJavascript("window.__pfGsi&&window.__pfGsi(" +
            (tok == null ? "null" : JSONObject.quote(tok)) + "," + (err == null ? "null" : JSONObject.quote(err)) + ")", null));
    }

    class Bridge {
        // Native Google account picker; the web side trades the ID token for a Supabase session.
        @JavascriptInterface
        public void googleSignIn(String clientId) {
            if (!trusted || clientId == null || !clientId.endsWith(".apps.googleusercontent.com")) return;
            runOnUiThread(() -> { gsiClient = clientId; googleSheet(clientId); });
        }

        // Notifications: the page registers pushToken() with the server, then turns them on.
        @JavascriptInterface
        public String pushToken() { if (!trusted) return ""; return InboxJob.token(MainActivity.this); }

        @JavascriptInterface
        public boolean notifAllowed() { if (!trusted) return false; return InboxJob.allowed(MainActivity.this); }

        @JavascriptInterface
        public boolean pushOn() { if (!trusted) return false; return InboxJob.on(MainActivity.this) && InboxJob.allowed(MainActivity.this); }

        @JavascriptInterface
        public void setPush(boolean on) { if (!trusted) return; InboxJob.setOn(MainActivity.this, on); if (on) InboxJob.checkAsync(MainActivity.this); }

        @JavascriptInterface
        public void checkInbox() { if (!trusted) return; InboxJob.checkAsync(MainActivity.this); }

        // How notifications look and sound (Notify). The page keeps the choices as JSON.
        @JavascriptInterface
        public String notifyStyle() { return trusted ? Notify.style(MainActivity.this).toString() : "{}"; }

        @JavascriptInterface
        public void setNotifyStyle(String json) { if (trusted && json != null) Notify.setStyle(MainActivity.this, json); }

        @JavascriptInterface
        public void notifyPreview(String sound, String vibe) { if (trusted) Notify.preview(MainActivity.this, sound, vibe); }

        // One of the given kind, exactly as it will come.
        @JavascriptInterface
        public void notifyTry(String kind, String title, String body) { if (!trusted || kind == null) return;
            Notify.channels(MainActivity.this);
            Notify.post(MainActivity.this, Notify.style(MainActivity.this), kind, false, title, body, "/", "try-" + kind);
        }

        // kind "phone" opens the phone's own sounds, "file" any audio file (Android 10 and later).
        @JavascriptInterface
        public void pickSound(String from, String now) { if (!trusted) return;
            runOnUiThread(() -> {
                try {
                    if ("file".equals(from)) startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*"), PICK_AUDIO);
                    else startActivityForResult(new Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALL).putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Notification sound")
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false).putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, false)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, now != null && now.startsWith("content:") ? Uri.parse(now) : null), PICK_SOUND);
                } catch (Exception e) { soundPicked("failed", null); }
            });
        }

        @JavascriptInterface
        public boolean canPickFile() { return Build.VERSION.SDK_INT >= 29; }

        // Android's own page for one kind (Do Not Disturb, lock screen), or for all of Paisafolio.
        @JavascriptInterface
        public void notifySystem(String kind) { if (!trusted) return;
            runOnUiThread(() -> {
                Notify.channels(MainActivity.this);
                boolean one = kind != null && !kind.isEmpty();
                Intent i = new Intent(one ? Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS : Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                if (one) i.putExtra(Settings.EXTRA_CHANNEL_ID, Notify.id(Notify.style(MainActivity.this), kind));
                try { startActivity(i); } catch (Exception e) { appSettings(); }
            });
        }

        // Payment messages from other apps (PayListener). Android asks for the access itself.
        @JavascriptInterface
        public boolean payAllowed() { return trusted && PayListener.allowed(MainActivity.this); }

        @JavascriptInterface
        public void askPay() { if (!trusted) return;
            runOnUiThread(() -> {
                Intent all = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
                try {
                    startActivity(Build.VERSION.SDK_INT < 30 ? all : new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                        .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(MainActivity.this, PayListener.class).flattenToString()));
                } catch (Exception e) { try { startActivity(all); } catch (Exception ignored) {} }
            });
        }

        // This app's own page in Android settings, where restricted settings are allowed.
        @JavascriptInterface
        public void appSettings() { if (!trusted) return;
            runOnUiThread(() -> { try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))); } catch (Exception ignored) {} });
        }

        @JavascriptInterface
        public String payApps() { return trusted ? (payList != null ? payList : PayListener.list(MainActivity.this)) : "[]"; }

        // Loads the list, then tells the page 'payapps'. Xiaomi and some others have a permission
        // of their own for seeing other apps; without it the list is cut short.
        @JavascriptInterface
        public void loadPayApps() { if (!trusted) return;
            final String p = "com.android.permission.GET_INSTALLED_APPS";
            runOnUiThread(() -> {
                try {
                    if (getPackageManager().getPermissionInfo(p, 0) != null && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED
                        && !InboxJob.prefs(MainActivity.this).getBoolean("askedApps", false)) {
                        InboxJob.prefs(MainActivity.this).edit().putBoolean("askedApps", true).apply();
                        requestPermissions(new String[]{ p }, ASK_APPS);
                        return;
                    }
                } catch (PackageManager.NameNotFoundException ignored) {}
                MainActivity.this.loadPayApps();
            });
        }

        @JavascriptInterface
        public String payIcon(String pkg) { return trusted && pkg != null ? PayListener.icon(MainActivity.this, pkg) : ""; }

        @JavascriptInterface
        public String payHealth() { return trusted ? PayListener.health(MainActivity.this) : "{}"; }

        @JavascriptInterface
        public void setPayPaused(boolean off) { if (trusted) InboxJob.prefs(MainActivity.this).edit().putBoolean(PayListener.PAUSED, off).apply(); }

        // A real notification of our own, to see that the whole way round works.
        @JavascriptInterface
        public void payTest() { if (!trusted) return;
            PayListener.wake(MainActivity.this);
            Notify.show(MainActivity.this, "Paisafolio test", "You have paid Rs. " + (10 + System.currentTimeMillis() / 1000 % 900) + " to Test Shop", "/", PayListener.TEST);
        }

        // Where the phone decides which apps may run in the background.
        @JavascriptInterface
        public void payKeep() { if (!trusted) return;
            runOnUiThread(() -> {
                try { startActivity(new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"))); }
                catch (Exception e) { appSettings(); }
            });
        }

        @JavascriptInterface
        public void setPayApps(String json) { if (trusted && json != null) PayListener.setApps(MainActivity.this, json); }

        @JavascriptInterface
        public String payQueue() { return trusted ? PayListener.queue(MainActivity.this) : "[]"; }

        @JavascriptInterface
        public void payDone(String ids) { if (trusted && ids != null) PayListener.done(MainActivity.this, ids); }

        // Answers window.__pfNotif(allowed); Android 13+ asks the user first.
        @JavascriptInterface
        public void askNotif() { if (!trusted) return;
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !InboxJob.allowed(MainActivity.this)
                    && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{ android.Manifest.permission.POST_NOTIFICATIONS }, ASK_NOTIF);
                else notifAnswer();
            });
        }

        // The page asks to draw behind the system bars and gets their height, or "" when it can't.
        @JavascriptInterface
        public String edge() {
            if (!trusted || Build.VERSION.SDK_INT < 30) return "";
            edge = true;
            runOnUiThread(() -> setEdge(true));
            return safe.isEmpty() ? "0,0" : safe;
        }

        @JavascriptInterface
        public void ready() { if (!trusted) return; runOnUiThread(MainActivity.this::markReady); }

        @JavascriptInterface
        public void setBars(String hex, boolean isLight) { if (!trusted) return;
            runOnUiThread(() -> {
                int c;
                try { c = Color.parseColor(hex.trim()); } catch (Exception e) { return; }
                prefs.edit().putInt("bg", c).putBoolean("light", isLight).apply();
                applyBars(c, isLight);
                // Next cold start opens on the matching splash colour.
                if (Build.VERSION.SDK_INT >= 33) getSplashScreen().setSplashScreenTheme(isLight ? R.style.SplashLight : R.style.AppTheme);
            });
        }

        @JavascriptInterface
        public void haptic(String type, String level) { if (!trusted) return; vibrate(type, level); }

        @JavascriptInterface
        public int bioStatus() { if (!trusted) return 2; return MainActivity.this.bioStatus(); }

        @JavascriptInterface
        public boolean bioEnabled() { if (!trusted) return false; return prefs.getBoolean("bio", false); }

        @JavascriptInterface
        public void setBioEnabled(boolean on) { if (!trusted) return; prefs.edit().putBoolean("bio", on).apply(); }

        @JavascriptInterface
        public void bioPrompt(String title) { if (!trusted) return; runOnUiThread(() -> showBio(title)); }

        @JavascriptInterface
        public boolean hideRecents() { if (!trusted) return false; return prefs.getBoolean("secure", false); }

        @JavascriptInterface
        public void setHideRecents(boolean on) { if (!trusted) return;
            prefs.edit().putBoolean("secure", on).apply();
            runOnUiThread(() -> applyHideRecents(on));
        }

        @JavascriptInterface
        public String version() { if (!trusted) return "";
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Exception e) { return ""; }
        }

        @SuppressWarnings("deprecation")
        @JavascriptInterface
        public int versionCode() { if (!trusted) return 0;
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
            catch (Exception e) { return 0; }
        }

        @JavascriptInterface
        public void installUpdate() { if (!trusted) return; runOnUiThread(MainActivity.this::downloadUpdate); }

        // The wordmark on the next splash uses the typeface picked in Settings.
        @JavascriptInterface
        public void setFont(String id) { if (!trusted || id == null || !id.matches("[a-z]{2,12}")) return;
            prefs.edit().putString("font", id).apply();
        }

        @JavascriptInterface
        public void save(String dataUrl, String name) { if (!trusted) return;
            try {
                int comma = dataUrl.indexOf(',');
                String head = dataUrl.substring(0, Math.max(comma, 0));
                String mime = head.startsWith("data:") ? head.substring(5).split(";")[0] : "application/octet-stream";
                byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
                String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime.isEmpty() ? "application/octet-stream" : mime);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    try (OutputStream os = getContentResolver().openOutputStream(uri)) { os.write(bytes); }
                } else {
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    dir.mkdirs();
                    try (FileOutputStream os = new FileOutputStream(new File(dir, safe))) { os.write(bytes); }
                }
                toast("Saved to Downloads: " + safe);
            } catch (Exception e) {
                toast("Couldn't save the file");
            }
        }
    }

    void trust(String url) {
        Uri u = Uri.parse(url == null ? "" : url);
        trusted = "https".equals(u.getScheme()) && HOST.equals(u.getHost());
    }

    void toast(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }
}
