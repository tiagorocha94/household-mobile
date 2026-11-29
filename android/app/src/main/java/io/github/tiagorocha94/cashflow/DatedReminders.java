package io.github.tiagorocha94.cashflow;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Reminders for one day each, about noon, that the app works out and sends as a list: the list
 * replaces the one before. Each opens the app on its own link when tapped.
 */
final class DatedReminders {

    static final String ACTION = "io.github.tiagorocha94.cashflow.DATED_REMINDER";
    static final String ITEMS = "dated_items";
    static final String LINK_PREFIX = "cashflow://reminder/";
    private static final int REQUEST_PREFIX = 0x60000000;
    private static final int NOTIFICATION_PREFIX = 0x50000000;

    private DatedReminders() {}

    /** The same key always gives the same code, so an alarm can be replaced or cancelled. */
    static int requestCode(String key) {
        return REQUEST_PREFIX | (key.hashCode() & 0x0fffffff);
    }

    static int notificationId(String key) {
        return NOTIFICATION_PREFIX | (key.hashCode() & 0x0fffffff);
    }

    static boolean validLink(String url) {
        return url != null && url.startsWith(LINK_PREFIX) && url.length() > LINK_PREFIX.length();
    }

    /** Schedules the requested reminders and cancels the ones that are no longer wanted. */
    static boolean sync(Context context, JSONArray requested) {
        AlarmManager alarmManager = alarmManager(context);
        if (alarmManager == null) return false;
        JSONArray previous = stored(context);
        JSONArray active = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < requested.length(); i++) {
            JSONObject item = requested.optJSONObject(i);
            if (item == null) continue;
            long triggerAt = PendingSchedule.triggerMillis(item.optString("date"), now);
            // A reminder whose day passed is not replayed.
            if (triggerAt <= 0) continue;
            active.put(item);
            schedule(context, alarmManager, item, triggerAt);
        }
        for (int i = 0; i < previous.length(); i++) {
            JSONObject item = previous.optJSONObject(i);
            if (item != null && !contains(active, item)) cancelAlarm(context, item);
        }
        save(context, active);
        return true;
    }

    /** Sets the alarms again from what was last sent (after a restart or a change of the clock). */
    static void restore(Context context) {
        AlarmManager alarmManager = alarmManager(context);
        if (alarmManager == null) {
            Log.e("CashflowNotifications", "Could not restore reminders: alarm service unavailable.");
            return;
        }
        JSONArray saved = stored(context);
        JSONArray active = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < saved.length(); i++) {
            JSONObject item = saved.optJSONObject(i);
            if (item == null) continue;
            long triggerAt = PendingSchedule.triggerMillis(item.optString("date"), now);
            if (triggerAt <= 0) {
                cancelAlarm(context, item);
                continue;
            }
            active.put(item);
            schedule(context, alarmManager, item, triggerAt);
        }
        save(context, active);
    }

    /** Posts the reminder an alarm fired for, if it is still one the app asked for. */
    static void fire(Context context, Intent intent) {
        String key = intent.getStringExtra("key");
        String date = intent.getStringExtra("date");
        if (key == null || date == null) return;
        JSONArray saved = stored(context);
        JSONArray rest = new JSONArray();
        JSONObject due = null;
        for (int i = 0; i < saved.length(); i++) {
            JSONObject item = saved.optJSONObject(i);
            if (item == null) continue;
            if (key.equals(item.optString("key")) && date.equals(item.optString("date"))) {
                due = item;
            } else {
                rest.put(item);
            }
        }
        if (due == null) return;
        NotificationPresenter.showLink(
            context,
            notificationId(key),
            requestCode(key),
            due.optString("title"),
            due.optString("body"),
            due.optString("url")
        );
        save(context, rest);
    }

    /** Cancels every alarm. Notifications already in the shade stay: dismissing them is the person's choice. */
    static void cancelAll(Context context) {
        JSONArray saved = stored(context);
        for (int i = 0; i < saved.length(); i++) {
            JSONObject item = saved.optJSONObject(i);
            if (item != null) cancelAlarm(context, item);
        }
        save(context, new JSONArray());
    }

    private static void schedule(
        Context context,
        AlarmManager alarmManager,
        JSONObject item,
        long triggerAt
    ) {
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            context,
            requestCode(item.optString("key")),
            alarmIntent(context, item),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        } else {
            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        }
    }

    private static void cancelAlarm(Context context, JSONObject item) {
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            context,
            requestCode(item.optString("key")),
            alarmIntent(context, item),
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (pendingIntent == null) return;
        AlarmManager alarmManager = alarmManager(context);
        if (alarmManager != null) alarmManager.cancel(pendingIntent);
        pendingIntent.cancel();
    }

    private static Intent alarmIntent(Context context, JSONObject item) {
        String key = item.optString("key");
        String date = item.optString("date");
        Intent intent = new Intent(context, CashflowNotificationReceiver.class);
        intent.setAction(ACTION);
        intent.setData(Uri.parse("cashflow://dated-reminder/" + Uri.encode(key) + "/" + date));
        intent.putExtra("key", key);
        intent.putExtra("date", date);
        return intent;
    }

    private static boolean contains(JSONArray items, JSONObject wanted) {
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (
                item != null
                    && item.optString("key").equals(wanted.optString("key"))
                    && item.optString("date").equals(wanted.optString("date"))
            ) return true;
        }
        return false;
    }

    private static JSONArray stored(Context context) {
        String value = context
            .getSharedPreferences(CashflowNotificationReceiver.PREFERENCES, Context.MODE_PRIVATE)
            .getString(ITEMS, "[]");
        try {
            return new JSONArray(value);
        } catch (JSONException error) {
            Log.e("CashflowNotifications", "Stored reminder data is invalid.", error);
            return new JSONArray();
        }
    }

    private static void save(Context context, JSONArray items) {
        context
            .getSharedPreferences(CashflowNotificationReceiver.PREFERENCES, Context.MODE_PRIVATE)
            .edit()
            .putString(ITEMS, items.toString())
            .apply();
    }

    private static AlarmManager alarmManager(Context context) {
        return (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    }
}
