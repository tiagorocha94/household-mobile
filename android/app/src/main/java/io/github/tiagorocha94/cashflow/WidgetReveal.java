package io.github.tiagorocha94.cashflow;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * The tap on a widget's eye: while Hide amounts is on, it shows the amounts for a short moment,
 * on that widget only. Nothing here is saved beyond the moment the reveal ends; the app starting
 * or sending new data to a widget hides it again.
 */
final class WidgetReveal {

    static final String ACTION_TOGGLE = "io.github.tiagorocha94.cashflow.TOGGLE_REVEAL";
    static final String ACTION_HIDE = "io.github.tiagorocha94.cashflow.HIDE_REVEAL";
    static final String EXTRA_WIDGET_ID = "widgetId";
    /** How long the amounts stay shown. Android decides the exact moment the alarm runs. */
    static final long REVEAL_MILLIS = 12_000L;
    private static final String KEY_PREFIX = "reveal_";

    private WidgetReveal() {}

    /** True while a reveal that ends at {@code until} has not ended. */
    static boolean isRevealed(long until, long nowMillis) {
        return until > nowMillis;
    }

    static String key(String widget, int widgetId) {
        return KEY_PREFIX + widget + "_" + widgetId;
    }

    static boolean revealed(SharedPreferences preferences, String widget, int widgetId) {
        return isRevealed(preferences.getLong(key(widget, widgetId), 0L), System.currentTimeMillis());
    }

    /** The broadcast a tap on the eye sends to the widget's own provider. */
    static PendingIntent toggleIntent(Context context, Class<?> provider, int widgetId) {
        Intent intent = new Intent(context, provider);
        intent.setAction(ACTION_TOGGLE);
        intent.putExtra(EXTRA_WIDGET_ID, widgetId);
        return PendingIntent.getBroadcast(
            context,
            requestCode(provider, widgetId),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    /** Shows the amounts for a moment, or hides them again at once when they are showing. */
    static void toggle(
        Context context,
        SharedPreferences preferences,
        Class<?> provider,
        String widget,
        int widgetId
    ) {
        long now = System.currentTimeMillis();
        boolean showing = isRevealed(preferences.getLong(key(widget, widgetId), 0L), now);
        PendingIntent hide = hideIntent(context, provider, widgetId);
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (showing) {
            preferences.edit().remove(key(widget, widgetId)).apply();
            if (alarms != null) alarms.cancel(hide);
            return;
        }
        long until = now + REVEAL_MILLIS;
        preferences.edit().putLong(key(widget, widgetId), until).apply();
        if (alarms != null) {
            // Not an exact alarm: that needs a permission, and a second or two late does no harm.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC, until, hide);
            } else {
                alarms.set(AlarmManager.RTC, until, hide);
            }
        }
    }

    /** Hides every reveal of a kind of widget, because new data came from the app. */
    static void reset(SharedPreferences preferences, String widget) {
        String prefix = key(widget, 0).replaceAll("0$", "");
        List<String> found = new ArrayList<>();
        for (Map.Entry<String, ?> entry : preferences.getAll().entrySet()) {
            if (entry.getKey().startsWith(prefix)) found.add(entry.getKey());
        }
        if (found.isEmpty()) return;
        SharedPreferences.Editor editor = preferences.edit();
        for (String name : found) editor.remove(name);
        editor.apply();
    }

    private static PendingIntent hideIntent(Context context, Class<?> provider, int widgetId) {
        Intent intent = new Intent(context, provider);
        intent.setAction(ACTION_HIDE);
        intent.putExtra(EXTRA_WIDGET_ID, widgetId);
        return PendingIntent.getBroadcast(
            context,
            requestCode(provider, widgetId) + 1,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    /** Each provider and widget gets its own pair of request codes (toggle, hide). */
    static int requestCode(Class<?> provider, int widgetId) {
        return 0x40000000 + (provider.getSimpleName().hashCode() & 0xFFFF) * 4096 + (widgetId & 0x7FF) * 2;
    }
}
