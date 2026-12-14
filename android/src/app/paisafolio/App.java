package app.paisafolio;

import android.app.Application;

import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;

// Starts Firebase from the build's settings (no google-services.json), so pushes
// can wake the app even when it is closed.
public class App extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        if (!fcm()) return;
        try {
            if (FirebaseApp.getApps(this).isEmpty())
                FirebaseApp.initializeApp(this, new FirebaseOptions.Builder()
                    .setApplicationId(BuildConfig.FB_APP_ID)
                    .setApiKey(BuildConfig.FB_API_KEY)
                    .setProjectId(BuildConfig.FB_PROJECT_ID)
                    .setGcmSenderId(BuildConfig.FB_SENDER_ID)
                    .build());
            FirebaseMessaging.getInstance().getToken().addOnSuccessListener(t -> InboxJob.setFcmToken(this, t));
        } catch (Exception ignored) {}
    }

    static boolean fcm() { return !BuildConfig.FB_APP_ID.isEmpty(); }
}
