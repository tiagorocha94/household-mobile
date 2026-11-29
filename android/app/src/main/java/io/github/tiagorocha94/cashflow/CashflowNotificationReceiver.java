package io.github.tiagorocha94.cashflow;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class CashflowNotificationReceiver extends BroadcastReceiver {

    static final String EXTRA_TITLE = "title";
    static final String EXTRA_BODY = "body";
    static final String EXTRA_RECURRING_ID = "recurring_id";
    static final String EXTRA_DUE_DATE = "due_date";
    static final String EXTRA_AUTOMATIC_DATE = "automatic_date";
    static final String ACTION_MONTH_END = "io.github.tiagorocha94.cashflow.MONTH_END_NOTIFICATION";
    static final String ACTION_PENDING = "io.github.tiagorocha94.cashflow.PENDING_NOTIFICATION";
    static final String PREFERENCES = "cashflow_notifications";
    static final String ENABLED = "enabled";
    static final String MONTH_END_TITLE = "month_end_title";
    static final String MONTH_END_BODY = "month_end_body";
    static final String RECURRING_ITEMS = "recurring_items";
    static final int MONTH_END_REQUEST_CODE = 4102;
    static final int MONTH_END_NOTIFICATION_ID = 4102;

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (
            Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                || Intent.ACTION_DATE_CHANGED.equals(action)
                || Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
        ) {
            rescheduleMonthEnd(context);
            reschedulePending(context);
            if (isMonthEndEnabled(context)) DatedReminders.restore(context);
            else DatedReminders.cancelAll(context);
            return;
        }
        if (DatedReminders.ACTION.equals(action)) {
            if (isMonthEndEnabled(context)) DatedReminders.fire(context, intent);
            return;
        }

        boolean monthEnd = ACTION_MONTH_END.equals(action);
        boolean pending = ACTION_PENDING.equals(action);
        if (!monthEnd && !pending) return;
        if (!isMonthEndEnabled(context)) return;
        if (pending && !isCurrentPendingReminder(context, intent)) return;
        NotificationPresenter.show(context, intent, pending, false);
        if (monthEnd) rescheduleMonthEnd(context);
        if (pending) advancePendingReminder(context, intent);
    }

    static boolean showAutomaticMovementsNotification(
        Context context,
        String date,
        String title,
        String body
    ) {
        if (!isMonthEndEnabled(context)) return true;
        Intent intent = new Intent();
        intent.putExtra(EXTRA_TITLE, title);
        intent.putExtra(EXTRA_BODY, body);
        intent.putExtra(EXTRA_AUTOMATIC_DATE, date);
        return NotificationPresenter.show(context, intent, false, true);
    }

    static boolean scheduleMonthEnd(Context context, String title, String body) {
        AlarmManager alarmManager = alarmManager(context);
        if (alarmManager == null) return false;
        Intent intent = new Intent(context, CashflowNotificationReceiver.class);
        intent.setAction(ACTION_MONTH_END);
        intent.putExtra(EXTRA_TITLE, title);
        intent.putExtra(EXTRA_BODY, body);
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            context,
            MONTH_END_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        long triggerAt = MonthEndSchedule.nextTriggerMillis(System.currentTimeMillis());
        // Like the reminders for recurring movements: a plain set() is held back while the phone
        // is idle (screen off at noon), sometimes for hours, so the reminder looked missing.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        } else {
            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        }
        return true;
    }

    static void cancelMonthEnd(Context context) {
        AlarmManager alarmManager = alarmManager(context);
        Intent intent = new Intent(context, CashflowNotificationReceiver.class);
        intent.setAction(ACTION_MONTH_END);
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            context,
            MONTH_END_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (pendingIntent != null) {
            if (alarmManager != null) alarmManager.cancel(pendingIntent);
            pendingIntent.cancel();
        }
        NotificationManager notificationManager = NotificationPresenter.notificationManager(context);
        if (notificationManager != null) notificationManager.cancel(MONTH_END_NOTIFICATION_ID);
    }

    static boolean syncPending(Context context, JSONArray requested, String title, String body) {
        AlarmManager alarmManager = alarmManager(context);
        if (alarmManager == null) return false;
        JSONArray previous = storedRecurring(context);
        JSONArray active = new JSONArray();
        for (int i = 0; i < requested.length(); i++) {
            JSONObject item = requested.optJSONObject(i);
            if (item == null) continue;
            int id = item.optInt("id", -1);
            String nextDue = item.optString("nextDue", "");
            long triggerAt = PendingSchedule.triggerMillis(nextDue, System.currentTimeMillis());
            if (id <= 0) continue;
            JSONObject saved = new JSONObject();
            try {
                saved.put("id", id);
                saved.put("frequency", item.optString("frequency"));
                saved.put("startDate", item.optString("startDate"));
                saved.put("nextDue", nextDue);
                saved.put("endDate", item.optString("endDate"));
                saved.put(EXTRA_TITLE, title);
                saved.put(EXTRA_BODY, body);
            } catch (JSONException error) {
                Log.e("CashflowNotifications", "Could not save a recurring reminder.", error);
                return false;
            }
            active.put(saved);
            if (triggerAt > 0) schedulePending(context, alarmManager, saved, triggerAt);
        }

        for (int i = 0; i < previous.length(); i++) {
            JSONObject item = previous.optJSONObject(i);
            if (item == null) continue;
            int id = item.optInt("id", -1);
            String nextDue = item.optString("nextDue", "");
            if (id > 0 && !containsReminder(active, id, nextDue)) {
                cancelPendingAlarm(context, id, nextDue);
            }
        }
        saveRecurring(context, active);
        return true;
    }

    private static void rescheduleMonthEnd(Context context) {
        SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        if (!preferences.getBoolean(ENABLED, false)) return;
        NotificationManager manager = NotificationPresenter.notificationManager(context);
        if (manager == null || !manager.areNotificationsEnabled()) {
            cancelMonthEnd(context);
            return;
        }
        String title = preferences.getString(MONTH_END_TITLE, null);
        String body = preferences.getString(MONTH_END_BODY, null);
        if (title == null || body == null || !scheduleMonthEnd(context, title, body)) {
            Log.e("CashflowNotifications", "Could not reschedule the month-end reminder.");
        }
    }

    private static void reschedulePending(Context context) {
        if (!isMonthEndEnabled(context)) {
            cancelAllPending(context);
            return;
        }
        JSONArray saved = storedRecurring(context);
        if (saved.length() == 0) return;
        AlarmManager alarmManager = alarmManager(context);
        if (alarmManager == null) {
            Log.e("CashflowNotifications", "Could not reschedule pending reminders: alarm service unavailable.");
            return;
        }
        JSONArray active = new JSONArray();
        for (int i = 0; i < saved.length(); i++) {
            JSONObject item = saved.optJSONObject(i);
            if (item == null) continue;
            int id = item.optInt("id", -1);
            String originalDueDate = item.optString("nextDue", "");
            long nowMillis = System.currentTimeMillis();
            String nextDue = PendingSchedule.nextFutureDate(
                item.optString("frequency"),
                item.optString("startDate"),
                originalDueDate,
                item.optString("endDate"),
                nowMillis
            );
            long triggerAt = PendingSchedule.triggerMillis(nextDue, nowMillis);
            if (id <= 0 || triggerAt <= 0) {
                if (id > 0) cancelPendingAlarm(context, id, originalDueDate);
                continue;
            }
            if (!originalDueDate.equals(nextDue)) {
                cancelPendingAlarm(context, id, originalDueDate);
                try {
                    item.put("nextDue", nextDue);
                } catch (JSONException error) {
                    Log.e("CashflowNotifications", "Could not advance a missed recurring reminder.", error);
                    continue;
                }
            }
            if (containsReminder(active, id, nextDue)) continue;
            schedulePending(context, alarmManager, item, triggerAt);
            active.put(item);
        }
        saveRecurring(context, active);
    }

    private static void schedulePending(Context context, AlarmManager alarmManager, JSONObject item, long triggerAt) {
        int id = item.optInt("id", -1);
        String dueDate = item.optString("nextDue", "");
        Intent intent = new Intent(context, CashflowNotificationReceiver.class);
        intent.setAction(ACTION_PENDING);
        intent.setData(Uri.parse("cashflow://pending-reminder/" + id + "/" + dueDate));
        intent.putExtra(EXTRA_RECURRING_ID, id);
        intent.putExtra(EXTRA_DUE_DATE, dueDate);
        intent.putExtra(EXTRA_TITLE, item.optString(EXTRA_TITLE));
        intent.putExtra(EXTRA_BODY, item.optString(EXTRA_BODY));
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            context,
            id,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        } else {
            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        }
    }

    private static boolean isCurrentPendingReminder(Context context, Intent intent) {
        int id = intent.getIntExtra(EXTRA_RECURRING_ID, -1);
        String dueDate = intent.getStringExtra(EXTRA_DUE_DATE);
        return containsReminder(storedRecurring(context), id, dueDate);
    }

    private static void advancePendingReminder(Context context, Intent intent) {
        int id = intent.getIntExtra(EXTRA_RECURRING_ID, -1);
        String dueDate = intent.getStringExtra(EXTRA_DUE_DATE);
        JSONArray saved = storedRecurring(context);
        JSONArray updated = new JSONArray();
        AlarmManager alarmManager = alarmManager(context);
        for (int i = 0; i < saved.length(); i++) {
            JSONObject item = saved.optJSONObject(i);
            if (item == null) continue;
            if (item.optInt("id", -1) != id || !item.optString("nextDue").equals(dueDate)) {
                updated.put(item);
                continue;
            }

            String nextDue = PendingSchedule.nextDate(
                item.optString("frequency"),
                item.optString("startDate"),
                dueDate
            );
            String endDate = item.optString("endDate");
            if (
                nextDue == null
                    || (endDate.length() > 0 && !"null".equals(endDate) && nextDue.compareTo(endDate) > 0)
                    || alarmManager == null
            ) {
                cancelPendingAlarm(context, id, dueDate);
                continue;
            }
            cancelPendingAlarm(context, id, dueDate);
            if (containsReminder(saved, id, nextDue)) continue;
            try {
                item.put("nextDue", nextDue);
            } catch (JSONException error) {
                Log.e("CashflowNotifications", "Could not advance a recurring reminder.", error);
                updated.put(item);
                continue;
            }
            updated.put(item);
            long triggerAt = PendingSchedule.triggerMillis(nextDue, System.currentTimeMillis());
            if (triggerAt > 0) schedulePending(context, alarmManager, item, triggerAt);
        }
        saveRecurring(context, updated);
    }

    private static void cancelPendingAlarm(Context context, int id, String dueDate) {
        AlarmManager alarmManager = alarmManager(context);
        Intent intent = new Intent(context, CashflowNotificationReceiver.class);
        intent.setAction(ACTION_PENDING);
        intent.setData(Uri.parse("cashflow://pending-reminder/" + id + "/" + dueDate));
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            context,
            id,
            intent,
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (pendingIntent != null) {
            if (alarmManager != null) alarmManager.cancel(pendingIntent);
            pendingIntent.cancel();
        }
    }

    static void cancelAllPending(Context context) {
        JSONArray saved = storedRecurring(context);
        for (int i = 0; i < saved.length(); i++) {
            JSONObject item = saved.optJSONObject(i);
            if (item != null) {
                int id = item.optInt("id", -1);
                String dueDate = item.optString("nextDue", "");
                cancelPendingAlarm(context, id, dueDate);
                NotificationManager manager = NotificationPresenter.notificationManager(context);
                if (manager != null) manager.cancel(NotificationPresenter.pendingNotificationId(id, dueDate));
            }
        }
        saveRecurring(context, new JSONArray());
    }

    private static JSONArray storedRecurring(Context context) {
        String value = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
            .getString(RECURRING_ITEMS, "[]");
        try {
            return new JSONArray(value);
        } catch (JSONException error) {
            Log.e("CashflowNotifications", "Stored recurring reminder data is invalid.", error);
            return new JSONArray();
        }
    }

    private static void saveRecurring(Context context, JSONArray recurring) {
        context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
            .edit()
            .putString(RECURRING_ITEMS, recurring.toString())
            .apply();
    }

    private static boolean containsReminder(JSONArray pending, int id, String dueDate) {
        for (int i = 0; i < pending.length(); i++) {
            JSONObject item = pending.optJSONObject(i);
            if (
                item != null
                    && item.optInt("id", -1) == id
                    && item.optString("nextDue").equals(dueDate)
            ) return true;
        }
        return false;
    }

    private static boolean isMonthEndEnabled(Context context) {
        return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
            .getBoolean(ENABLED, false);
    }

    private static AlarmManager alarmManager(Context context) {
        return (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    }
}
