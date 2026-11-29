package io.github.tiagorocha94.cashflow;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;

/** Builds and posts the kinds of notification: month end, pending, automatic and dated. */
final class NotificationPresenter {

    // The first channel (cashflow_reminders) had default importance: a quiet entry that is easy
    // to miss. Android keeps a channel's importance once it exists, so reminders use a new one
    // that shows a banner, and the old one is removed.
    private static final String CHANNEL_ID = "cashflow_reminders_banner";
    private static final String OLD_CHANNEL_ID = "cashflow_reminders";
    private static final int NOTIFICATION_COLOR = Color.rgb(15, 107, 92);

    private NotificationPresenter() {}

    static boolean show(
        Context context,
        Intent intent,
        boolean pending,
        boolean automatic
    ) {
        String title = intent.getStringExtra(CashflowNotificationReceiver.EXTRA_TITLE);
        String body = intent.getStringExtra(CashflowNotificationReceiver.EXTRA_BODY);
        if (title == null || title.isEmpty() || body == null || body.isEmpty()) return false;

        int recurringId = intent.getIntExtra(CashflowNotificationReceiver.EXTRA_RECURRING_ID, -1);
        String automaticDate = intent.getStringExtra(CashflowNotificationReceiver.EXTRA_AUTOMATIC_DATE);
        int requestCode;
        int notificationId;
        if (pending) {
            requestCode = recurringId;
            notificationId = pendingNotificationId(recurringId, intent.getStringExtra(CashflowNotificationReceiver.EXTRA_DUE_DATE));
        } else if (automatic) {
            requestCode = PendingSchedule.automaticNotificationId(automaticDate);
            notificationId = requestCode;
        } else {
            requestCode = CashflowNotificationReceiver.MONTH_END_REQUEST_CODE;
            notificationId = CashflowNotificationReceiver.MONTH_END_NOTIFICATION_ID;
        }
        Intent openApp = new Intent(context, MainActivity.class);
        openApp.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (pending && recurringId > 0) {
            openApp.setAction(Intent.ACTION_VIEW);
            openApp.setData(
                Uri.parse(
                    "cashflow://pending/"
                        + recurringId
                        + "/"
                        + intent.getStringExtra(CashflowNotificationReceiver.EXTRA_DUE_DATE)
                )
            );
        } else if (automatic && automaticDate != null) {
            openApp.setAction(Intent.ACTION_VIEW);
            openApp.setData(Uri.parse("cashflow://automatic/" + automaticDate));
        }
        return post(context, notificationId, requestCode, openApp, title, body);
    }

    /** A reminder that opens the app on a link of its own (see {@link DatedReminders}). */
    static boolean showLink(
        Context context,
        int notificationId,
        int requestCode,
        String title,
        String body,
        String url
    ) {
        if (
            title == null || title.isEmpty() || body == null || body.isEmpty()
                || !DatedReminders.validLink(url)
        ) return false;
        Intent openApp = new Intent(context, MainActivity.class);
        openApp.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openApp.setAction(Intent.ACTION_VIEW);
        openApp.setData(Uri.parse(url));
        return post(context, notificationId, requestCode, openApp, title, body);
    }

    private static boolean post(
        Context context,
        int notificationId,
        int requestCode,
        Intent openApp,
        String title,
        String body
    ) {
        NotificationManager notificationManager = notificationManager(context);
        if (notificationManager == null || !notificationManager.areNotificationsEnabled()) return false;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                context.getString(R.string.app_name),
                NotificationManager.IMPORTANCE_HIGH
            );
            notificationManager.createNotificationChannel(channel);
            notificationManager.deleteNotificationChannel(OLD_CHANNEL_ID);
        }
        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            requestCode,
            openApp,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification.Builder notification = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(context, CHANNEL_ID)
            : new Notification.Builder(context).setPriority(Notification.PRIORITY_HIGH);
        notification
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(NOTIFICATION_COLOR)
            .setContentTitle(title)
            .setContentText(body)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(contentIntent)
            .setAutoCancel(true);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            notification.setDefaults(Notification.DEFAULT_ALL);
        }
        notificationManager.notify(notificationId, notification.build());
        return true;
    }

    static int pendingNotificationId(int recurringId, String dueDate) {
        return 0x40000000 | ((recurringId * 31 + dueDate.hashCode()) & 0x3fffffff);
    }

    static NotificationManager notificationManager(Context context) {
        return (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    }
}
