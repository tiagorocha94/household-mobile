package io.github.tiagorocha94.cashflow;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "CashflowNotifications",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class CashflowNotificationsPlugin extends Plugin {

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            resolvePermission(call, true);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            resolvePermission(call, true);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationPermissionResult");
    }

    @PluginMethod
    public void showAutomaticMovementsNotification(PluginCall call) {
        String date = call.getString("date");
        Integer count = call.getInt("count");
        String title = call.getString("title");
        String body = call.getString("body");
        if (!isValidDate(date) || count == null || count <= 0 || isEmpty(title) || isEmpty(body)) {
            call.reject(
                "An automatic movement notification needs a valid date, count, title and message"
            );
            return;
        }

        Context context = getContext();
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            call.reject("Notification permission is not granted");
            return;
        }
        if (!notificationsAvailable(context)) {
            call.reject("Notifications are disabled for Cashflow");
            return;
        }
        if (
            !CashflowNotificationReceiver.showAutomaticMovementsNotification(
                context,
                date,
                title,
                body
            )
        ) {
            call.reject("Could not display the automatic movement notification");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void syncMonthEndNotification(PluginCall call) {
        boolean enabled = call.getData().optBoolean("enabled", false);
        Context context = getContext();
        SharedPreferences preferences = context.getSharedPreferences(
            CashflowNotificationReceiver.PREFERENCES,
            Context.MODE_PRIVATE
        );
        if (!enabled) {
            preferences.edit().putBoolean(CashflowNotificationReceiver.ENABLED, false).apply();
            CashflowNotificationReceiver.cancelMonthEnd(context);
            call.resolve();
            return;
        }

        String title = call.getString("title");
        String body = call.getString("body");
        if (isEmpty(title) || isEmpty(body)) {
            call.reject("A month-end notification title and message are required");
            return;
        }
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            CashflowNotificationReceiver.cancelMonthEnd(context);
            call.reject("Notification permission is not granted");
            return;
        }
        if (!notificationsAvailable(context)) {
            CashflowNotificationReceiver.cancelMonthEnd(context);
            call.reject("Notifications are disabled for Cashflow");
            return;
        }
        if (!CashflowNotificationReceiver.scheduleMonthEnd(context, title, body)) {
            call.reject("The Android alarm service is unavailable");
            return;
        }
        preferences.edit()
            .putBoolean(CashflowNotificationReceiver.ENABLED, true)
            .putString(CashflowNotificationReceiver.MONTH_END_TITLE, title)
            .putString(CashflowNotificationReceiver.MONTH_END_BODY, body)
            .apply();
        call.resolve();
    }

    @PluginMethod
    public void syncPendingNotifications(PluginCall call) {
        Context context = getContext();
        SharedPreferences preferences = context.getSharedPreferences(
            CashflowNotificationReceiver.PREFERENCES,
            Context.MODE_PRIVATE
        );
        boolean enabled = call.getData().optBoolean("enabled", false);
        if (!enabled) {
            cancelPendingNotifications(context, preferences);
            call.resolve();
            return;
        }

        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            cancelPendingNotifications(context, preferences);
            call.reject("Notification permission is not granted");
            return;
        }
        if (!notificationsAvailable(context)) {
            cancelPendingNotifications(context, preferences);
            call.reject("Notifications are disabled for Cashflow");
            return;
        }

        String title = call.getString("title");
        String body = call.getString("body");
        JSArray recurring = call.getArray("recurring");
        if (isEmpty(title) || isEmpty(body) || recurring == null) {
            call.reject("Pending notification text and recurring movement list are required");
            return;
        }
        java.util.HashSet<String> recurringOccurrences = new java.util.HashSet<>();
        for (int i = 0; i < recurring.length(); i++) {
            JSONObject item = recurring.optJSONObject(i);
            String endDate = item == null ? null : item.optString("endDate", "");
            String occurrence = item == null
                ? ""
                : item.optInt("id", -1) + ":" + item.optString("nextDue", "");
            if (
                item == null
                    || item.optInt("id", -1) <= 0
                    || !recurringOccurrences.add(occurrence)
                    || !isValidDate(item.optString("startDate", ""))
                    || !isValidDate(item.optString("nextDue", ""))
                    || (
                        !"monthly".equals(item.optString("frequency"))
                            && !"yearly".equals(item.optString("frequency"))
                    )
                    || (
                        endDate != null
                            && endDate.length() > 0
                            && !"null".equals(endDate)
                            && !isValidDate(endDate)
                    )
            ) {
                call.reject("Each pending reminder needs a valid recurring schedule");
                return;
            }
        }
        if (!CashflowNotificationReceiver.syncPending(context, recurring, title, body)) {
            call.reject("The Android alarm service is unavailable");
            return;
        }
        preferences.edit().putBoolean(CashflowNotificationReceiver.ENABLED, true).apply();
        call.resolve();
    }

    @PluginMethod
    public void syncDatedReminders(PluginCall call) {
        Context context = getContext();
        SharedPreferences preferences = context.getSharedPreferences(
            CashflowNotificationReceiver.PREFERENCES,
            Context.MODE_PRIVATE
        );
        if (!call.getData().optBoolean("enabled", false)) {
            DatedReminders.cancelAll(context);
            call.resolve();
            return;
        }
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            DatedReminders.cancelAll(context);
            call.reject("Notification permission is not granted");
            return;
        }
        if (!notificationsAvailable(context)) {
            DatedReminders.cancelAll(context);
            call.reject("Notifications are disabled for Cashflow");
            return;
        }
        JSArray reminders = call.getArray("reminders");
        if (reminders == null) {
            call.reject("A list of reminders is required");
            return;
        }
        java.util.HashSet<String> keys = new java.util.HashSet<>();
        for (int i = 0; i < reminders.length(); i++) {
            JSONObject item = reminders.optJSONObject(i);
            if (
                item == null
                    || isEmpty(item.optString("key"))
                    || !keys.add(item.optString("key"))
                    || !isValidDate(item.optString("date"))
                    || isEmpty(item.optString("title"))
                    || isEmpty(item.optString("body"))
                    || !DatedReminders.validLink(item.optString("url"))
            ) {
                call.reject("Each reminder needs a key, a valid date, a title, a message and a link");
                return;
            }
        }
        if (!DatedReminders.sync(context, reminders)) {
            call.reject("The Android alarm service is unavailable");
            return;
        }
        preferences.edit().putBoolean(CashflowNotificationReceiver.ENABLED, true).apply();
        call.resolve();
    }

    @PermissionCallback
    private void notificationPermissionResult(PluginCall call) {
        resolvePermission(call, getPermissionState("notifications") == PermissionState.GRANTED);
    }

    private void resolvePermission(PluginCall call, boolean granted) {
        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }

    private boolean isEmpty(String value) {
        return value == null || value.trim().isEmpty();
    }

    private boolean notificationsAvailable(Context context) {
        NotificationManager notificationManager = (NotificationManager) context.getSystemService(
            Context.NOTIFICATION_SERVICE
        );
        return notificationManager != null && notificationManager.areNotificationsEnabled();
    }

    private boolean isValidDate(String value) {
        if (value == null || !value.matches("\\d{4}-\\d{2}-\\d{2}")) return false;
        try {
            int year = Integer.parseInt(value.substring(0, 4));
            int month = Integer.parseInt(value.substring(5, 7));
            int day = Integer.parseInt(value.substring(8, 10));
            java.util.Calendar date = java.util.Calendar.getInstance();
            date.clear();
            date.setLenient(false);
            date.set(year, month - 1, day, 12, 0, 0);
            date.getTimeInMillis();
            return true;
        } catch (IllegalArgumentException error) {
            return false;
        }
    }

    private void cancelPendingNotifications(Context context, SharedPreferences preferences) {
        CashflowNotificationReceiver.cancelAllPending(context);
        preferences.edit()
            .putBoolean(CashflowNotificationReceiver.ENABLED, false)
            .apply();
    }
}
