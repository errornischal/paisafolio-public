package app.paisafolio;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.accounts.OperationCanceledException;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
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
import java.io.FileOutputStream;
import java.io.OutputStream;

// The Paisafolio web app in a full-screen WebView, with native splash, lock and bars.
public class MainActivity extends Activity {
    static final String HOME = "https://paisafolio.vercel.app/";
    static final String HOST = "paisafolio.vercel.app";
    // The JS bridge answers only while the main frame is the app itself.
    volatile boolean trusted = false;
    static final int PICK_FILE = 1, PICK_ACCOUNT = 2, ASK_NOTIF = 3;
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
    ValueAnimator glowPulse;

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
        padForSystemBars(root);
        applyBars(prefs.getInt("bg", light ? 0xFFEEF1F6 : 0xFF0E0E0E), light);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setUserAgentString(s.getUserAgentString() + " PaisafolioAndroid/2");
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
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { trust(url); }

            // Also fires on redirects and in-page navigation, with the committed URL.
            @Override
            public void doUpdateVisitedHistory(WebView v, String url, boolean reload) { trust(url); }

            @Override
            public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript(DOWNLOAD_HOOK, null);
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

        Uri start = getIntent() != null ? getIntent().getData() : null;
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(start != null && HOST.equals(start.getHost()) ? start.toString() : HOME);
    }

    // The system splash (Android 12+) shows only the background; this overlay plays the animated logo
    // and wordmark on every version, then fades away once the page is ready.
    void setupSplash() {
        if (Build.VERSION.SDK_INT >= 31) getSplashScreen().setOnExitAnimationListener(sv -> sv.remove());
        final PathInterpolator out = new PathInterpolator(0.16f, 1f, 0.3f, 1f);
        int bg = light ? 0xFFEEF1F6 : 0xFF0E0E0E;
        FrameLayout ov = new FrameLayout(this);
        ov.setBackgroundColor(bg);
        ov.setClickable(true);

        View glow = new View(this);
        GradientDrawable g = new GradientDrawable();
        g.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        g.setGradientRadius(dp(150));
        g.setColors(new int[]{light ? 0x40F8A81B : 0x38F8A81B, 0x00F8A81B});
        glow.setBackground(g);
        ov.addView(glow, new FrameLayout.LayoutParams(dp(300), dp(300), Gravity.CENTER));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        ImageView iv = new ImageView(this);
        iv.setImageResource(R.drawable.logo);
        col.addView(iv, new LinearLayout.LayoutParams(dp(92), dp(92)));
        TextView word = new TextView(this);
        word.setText("Paisafolio");
        word.setTextSize(26);
        word.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        word.setLetterSpacing(0.01f);
        word.setTextColor(light ? 0xFF10131A : 0xFFF5F5F5);
        LinearLayout.LayoutParams wl = new LinearLayout.LayoutParams(-2, -2);
        wl.topMargin = dp(18);
        col.addView(word, wl);
        ov.addView(col, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
        root.addView(ov, new FrameLayout.LayoutParams(-1, -1));
        splash = ov;

        glow.setAlpha(0f); glow.setScaleX(.5f); glow.setScaleY(.5f);
        glow.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(900).setInterpolator(out)
            .withEndAction(() -> {
                // Slow breathing while the page loads.
                glowPulse = ValueAnimator.ofFloat(1f, .72f);
                glowPulse.setDuration(1400);
                glowPulse.setRepeatMode(ValueAnimator.REVERSE);
                glowPulse.setRepeatCount(ValueAnimator.INFINITE);
                glowPulse.setInterpolator(new android.view.animation.AccelerateDecelerateInterpolator());
                glowPulse.addUpdateListener(v -> glow.setAlpha((float) v.getAnimatedValue()));
                glowPulse.start();
            }).start();
        iv.setAlpha(0f); iv.setScaleX(.86f); iv.setScaleY(.86f); iv.setTranslationY(dp(10));
        iv.animate().alpha(1f).scaleX(1f).scaleY(1f).translationY(0).setStartDelay(60).setDuration(700).setInterpolator(out).start();
        word.setAlpha(0f); word.setTranslationY(dp(14));
        word.animate().alpha(1f).translationY(0).setStartDelay(260).setDuration(640).setInterpolator(out).start();
    }

    void markReady() {
        if (ready) return;
        long wait = started + MIN_SPLASH_MS - SystemClock.uptimeMillis();
        if (wait > 0) { root.postDelayed(this::markReady, wait); return; }
        ready = true;
        if (splash != null) {
            final View s = splash;
            splash = null;
            if (glowPulse != null) glowPulse.cancel();
            View col = ((FrameLayout) s).getChildAt(1);
            col.animate().scaleX(1.06f).scaleY(1.06f).alpha(0f).setDuration(320)
                .setInterpolator(new AccelerateInterpolator(1.5f)).start();
            s.animate().alpha(0f).setStartDelay(120).setDuration(380)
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

    // Shown when the first load fails (offline before the app was ever cached).
    void showOffline() {
        if (offline != null) return;
        int ink = light ? 0xFF14171F : 0xFFF2F2F2, sub = light ? 0xFF5B6270 : 0xFF9A9A9A;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(32), 0, dp(32), 0);
        box.setBackgroundColor(light ? 0xFFEEF1F6 : 0xFF0E0E0E);
        box.setClickable(true);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo);
        box.addView(logo, new LinearLayout.LayoutParams(dp(88), dp(88)));
        TextView t = new TextView(this);
        t.setText("You're offline");
        t.setTextColor(ink);
        t.setTextSize(20);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(12), 0, dp(6));
        box.addView(t);
        TextView m = new TextView(this);
        m.setText("Paisafolio needs the internet the first time it opens. After that it works offline too.");
        m.setTextColor(sub);
        m.setTextSize(14);
        m.setGravity(Gravity.CENTER);
        m.setLineSpacing(0, 1.25f);
        box.addView(m);
        TextView retry = new TextView(this);
        retry.setText("Try again");
        retry.setTextColor(0xFF1A1205);
        retry.setTextSize(15);
        retry.setTypeface(Typeface.DEFAULT_BOLD);
        retry.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFFF5A623);
        bg.setCornerRadius(dp(14));
        retry.setBackground(bg);
        retry.setOnClickListener(v -> { root.removeView(offline); offline = null; web.reload(); });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(180), dp(48));
        lp.topMargin = dp(24);
        box.addView(retry, lp);
        offline = box;
        root.addView(box, new FrameLayout.LayoutParams(-1, -1));
    }

    // Keep the page clear of the status bar, navigation bar and keyboard.
    void padForSystemBars(View v0) {
        v0.setOnApplyWindowInsetsListener((v, in) -> {
            int l, t, r, b;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets ime = in.getInsets(WindowInsets.Type.ime());
                l = bars.left; t = bars.top; r = bars.right; b = Math.max(bars.bottom, ime.bottom);
            } else {
                l = in.getSystemWindowInsetLeft(); t = in.getSystemWindowInsetTop();
                r = in.getSystemWindowInsetRight(); b = in.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, b);
            return in;
        });
    }

    // Bars take the page's background; icons go dark on the light theme.
    @SuppressWarnings("deprecation")
    void applyBars(int color, boolean isLight) {
        light = isLight;
        root.setBackgroundColor(color);
        web.setBackgroundColor(color);
        Window w = getWindow();
        w.setStatusBarColor(color);
        w.setNavigationBarColor(color);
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

    // Shortcuts and links: route inside the running app instead of reloading it.
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri u = intent.getData();
        if (u == null || !HOST.equals(u.getHost())) return;
        String go = u.getQueryParameter("go");
        if (go != null && ready && offline == null) {
            web.evaluateJavascript("window.pfGo?pfGo(" + JSONObject.quote(go) + "):location.assign("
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
        web.evaluateJavascript("window.pfNative&&pfNative('pause')", null);
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.pfNative&&pfNative('resume')", null);
        InboxJob.checkAsync(this);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (req == ASK_NOTIF) { notifAnswer(); web.evaluateJavascript("window.pfNative&&pfNative('notif')", null); }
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
