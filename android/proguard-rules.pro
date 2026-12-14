# The WebView bridge is called by name from JavaScript.
-keepclassmembers class app.paisafolio.MainActivity$Bridge { @android.webkit.JavascriptInterface <methods>; }
