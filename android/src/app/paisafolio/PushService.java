package app.paisafolio;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

// Instant notifications from the server (data messages, shown the same way as inbox ones).
public class PushService extends FirebaseMessagingService {
    @Override
    public void onNewToken(String token) { InboxJob.setFcmToken(this, token); }

    @Override
    public void onMessageReceived(RemoteMessage m) {
        Map<String, String> d = m.getData();
        String title = d.get("title");
        if (title == null || !InboxJob.on(this) || !InboxJob.allowed(this)) return;
        InboxJob.show(this, title, d.getOrDefault("body", ""), d.getOrDefault("url", "/"), d.getOrDefault("tag", ""));
    }
}
