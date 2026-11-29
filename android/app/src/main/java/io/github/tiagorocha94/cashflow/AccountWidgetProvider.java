package io.github.tiagorocha94.cashflow;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The "In my account" widget: the person's own balance, as the app last worked it out, with a note
 * about what it does not include and how old it is. A tap opens the app. It cannot reach the server.
 */
public class AccountWidgetProvider extends AppWidgetProvider {

    static final String REVEAL = "account";

    /** The date or time zone changed: the age of the figure may have too, so draw it again. */
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (WidgetReveal.ACTION_TOGGLE.equals(action)) {
            WidgetReveal.toggle(
                context,
                context.getSharedPreferences(QuickAddWidgetProvider.PREFERENCES, Context.MODE_PRIVATE),
                AccountWidgetProvider.class,
                REVEAL,
                intent.getIntExtra(WidgetReveal.EXTRA_WIDGET_ID, 0)
            );
            updateAll(context);
            return;
        }
        if (WidgetReveal.ACTION_HIDE.equals(action)) {
            updateAll(context);
            return;
        }
        if (
            Intent.ACTION_DATE_CHANGED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
        ) {
            updateAll(context);
            return;
        }
        super.onReceive(context, intent);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) {
            manager.updateAppWidget(widgetId, views(context, widgetId));
        }
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, AccountWidgetProvider.class);
        int[] widgetIds = manager.getAppWidgetIds(provider);
        if (widgetIds.length > 0) {
            new AccountWidgetProvider().onUpdate(context, manager, widgetIds);
        }
    }

    /** What the app last sent, or null before it ever did. */
    private static JSONObject payload(SharedPreferences preferences) {
        String json = preferences.getString(CashflowWidgetPlugin.ACCOUNT_PAYLOAD, null);
        if (json == null) return null;
        try {
            return new JSONObject(json);
        } catch (JSONException error) {
            return null;
        }
    }

    private static RemoteViews views(Context context, int widgetId) {
        SharedPreferences preferences = context.getSharedPreferences(
            QuickAddWidgetProvider.PREFERENCES,
            Context.MODE_PRIVATE
        );
        boolean dark = QuickAddWidgetProvider.isDark(
            context,
            preferences.getString(QuickAddWidgetProvider.THEME, "system")
        );
        int accent = WidgetPalette.accent(
            preferences.getString(QuickAddWidgetProvider.ACCENT, "green"),
            dark
        );
        int textColor = WidgetPalette.text(dark);
        int mutedColor = WidgetPalette.muted(dark);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_account);
        views.setInt(
            R.id.account_root,
            "setBackgroundResource",
            dark ? R.drawable.widget_surface_dark : R.drawable.widget_surface_light
        );
        views.setInt(R.id.account_accent, "setBackgroundColor", accent);
        views.setTextColor(R.id.account_label, mutedColor);
        views.setTextColor(R.id.account_badge, mutedColor);
        views.setTextColor(R.id.account_note, mutedColor);

        JSONObject data = payload(preferences);
        String label = context.getString(R.string.widget_account_label);
        String amount = context.getString(R.string.widget_total_placeholder);
        String note = context.getString(R.string.widget_account_connect);
        String badge = "";
        boolean hasAmount = false;
        boolean revealed = false;
        boolean showEye = false;
        if (data != null) {
            label = data.optString("label", label);
            badge = data.optString("badge", "");
            boolean hiddenSetting = data.optBoolean("hidden", false) && !data.isNull("amountReal");
            revealed = hiddenSetting && WidgetReveal.revealed(preferences, REVEAL, widgetId);
            showEye = hiddenSetting;
            String key = revealed ? "amountReal" : "amount";
            String sent = data.isNull(key) ? null : data.optString(key, null);
            if (sent != null && !sent.isEmpty()) {
                amount = sent;
                hasAmount = true;
            } else {
                amount = data.optString("none", amount);
            }
            note = data.optString("note", "");
            if (hasAmount && note.isEmpty()) {
                note = AccountNote.age(
                    data.optString("readDay", ""),
                    System.currentTimeMillis(),
                    data.optString("updatedToday", ""),
                    data.optString("updatedYesterday", ""),
                    data.optString("updatedDaysAgo", "")
                );
            }
        }
        views.setViewVisibility(R.id.account_eye, showEye ? View.VISIBLE : View.GONE);
        views.setImageViewResource(
            R.id.account_eye,
            revealed ? R.drawable.widget_eye_off : R.drawable.widget_eye
        );
        views.setInt(R.id.account_eye, "setColorFilter", mutedColor);
        views.setContentDescription(
            R.id.account_eye,
            context.getString(revealed ? R.string.widget_hide_amounts : R.string.widget_show_amounts)
        );
        views.setOnClickPendingIntent(
            R.id.account_eye,
            WidgetReveal.toggleIntent(context, AccountWidgetProvider.class, widgetId)
        );
        views.setTextViewText(R.id.account_label, label);
        views.setTextViewText(R.id.account_badge, badge);
        views.setViewVisibility(R.id.account_badge, badge.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.account_amount, amount);
        views.setTextColor(R.id.account_amount, hasAmount ? textColor : mutedColor);
        views.setTextViewText(R.id.account_note, note);
        views.setViewVisibility(R.id.account_note, note.isEmpty() ? View.GONE : View.VISIBLE);
        views.setContentDescription(R.id.account_root, label + ": " + amount + (note.isEmpty() ? "" : ", " + note));
        views.setOnClickPendingIntent(R.id.account_root, QuickAddWidgetProvider.openAppIntent(context, widgetId));
        return views;
    }
}
