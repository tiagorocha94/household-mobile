package io.github.tiagorocha94.cashflow;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Goals widget: the saved total, then every active goal as a row with a bar. It can be made taller or
 * wider, and scrolls when there are more goals than fit. It draws what the app last sent.
 */
public class GoalsListWidgetProvider extends AppWidgetProvider {

    static final String REVEAL = "goals";

    /** The date or time zone changed: the age under the goals may have too, so draw it again. */
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (WidgetReveal.ACTION_TOGGLE.equals(action)) {
            WidgetReveal.toggle(
                context,
                context.getSharedPreferences(QuickAddWidgetProvider.PREFERENCES, Context.MODE_PRIVATE),
                GoalsListWidgetProvider.class,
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

    private static final int LIST_REQUEST_BASE = 0x30000000;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) {
            manager.updateAppWidget(widgetId, views(context, widgetId));
        }
        manager.notifyAppWidgetViewDataChanged(widgetIds, R.id.goals_list_view);
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, GoalsListWidgetProvider.class);
        int[] widgetIds = manager.getAppWidgetIds(provider);
        if (widgetIds.length > 0) {
            new GoalsListWidgetProvider().onUpdate(context, manager, widgetIds);
        }
    }

    /** The goals the app last sent, or null before it ever did. */
    static JSONObject payload(SharedPreferences preferences) {
        String json = preferences.getString(CashflowWidgetPlugin.GOALS_PAYLOAD, null);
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
        JSONObject goals = payload(preferences);
        boolean hasData = goals != null && goals.optBoolean("hasData", false);
        boolean hasRows = hasData && goals.optJSONArray("rows") != null && goals.optJSONArray("rows").length() > 0;

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_goals_list);
        views.setInt(
            R.id.goals_list_root,
            "setBackgroundResource",
            dark ? R.drawable.widget_surface_dark : R.drawable.widget_surface_light
        );
        views.setInt(R.id.goals_list_accent, "setBackgroundColor", accent);
        views.setTextColor(R.id.goals_list_title, WidgetPalette.text(dark));
        views.setTextColor(R.id.goals_list_summary, WidgetPalette.text(dark));
        views.setTextColor(R.id.goals_list_empty, WidgetPalette.muted(dark));

        String title = goals == null ? "" : goals.optString("title");
        views.setTextViewText(
            R.id.goals_list_title,
            title.isEmpty() ? context.getString(R.string.widget_goals_title) : title
        );
        boolean hiddenSetting = hasData && goals.optBoolean("hidden", false);
        boolean revealed = hiddenSetting && WidgetReveal.revealed(preferences, REVEAL, widgetId);
        views.setTextViewText(
            R.id.goals_list_summary,
            hasData ? goals.optString(revealed ? "savedReal" : "saved") : ""
        );
        views.setViewVisibility(R.id.goals_list_eye, hiddenSetting ? View.VISIBLE : View.GONE);
        views.setImageViewResource(
            R.id.goals_list_eye,
            revealed ? R.drawable.widget_eye_off : R.drawable.widget_eye
        );
        views.setInt(R.id.goals_list_eye, "setColorFilter", WidgetPalette.muted(dark));
        views.setContentDescription(
            R.id.goals_list_eye,
            context.getString(revealed ? R.string.widget_hide_amounts : R.string.widget_show_amounts)
        );
        views.setOnClickPendingIntent(
            R.id.goals_list_eye,
            WidgetReveal.toggleIntent(context, GoalsListWidgetProvider.class, widgetId)
        );
        String empty = goals == null ? "" : goals.optString("empty");
        views.setTextViewText(
            R.id.goals_list_empty,
            empty.isEmpty() ? context.getString(R.string.widget_goals_empty) : empty
        );
        String footer = hasRows
            ? AccountNote.goalsFooter(
                goals.optString("readDay", ""),
                System.currentTimeMillis(),
                goals.optString("updatedToday", ""),
                goals.optString("updatedYesterday", ""),
                goals.optString("updatedDaysAgo", ""),
                goals.optString("old", "")
            )
            : "";
        views.setTextViewText(R.id.goals_list_updated, footer);
        views.setTextColor(R.id.goals_list_updated, WidgetPalette.muted(dark));
        views.setViewVisibility(R.id.goals_list_updated, footer.isEmpty() ? View.GONE : View.VISIBLE);
        views.setViewVisibility(R.id.goals_list_empty, hasRows ? View.GONE : View.VISIBLE);
        views.setViewVisibility(R.id.goals_list_view, hasRows ? View.VISIBLE : View.GONE);

        Intent service = new Intent(context, GoalsListService.class);
        service.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        service.setData(Uri.parse(service.toUri(Intent.URI_INTENT_SCHEME)));
        views.setRemoteAdapter(R.id.goals_list_view, service);

        // The header and the empty message open the app on Goals; a row does the same, through a
        // template (the list cannot give each row its own intent when it is made).
        PendingIntent open = QuickAddWidgetProvider.goalsIntent(context, widgetId);
        views.setOnClickPendingIntent(R.id.goals_list_header, open);
        views.setOnClickPendingIntent(R.id.goals_list_empty, open);
        views.setPendingIntentTemplate(R.id.goals_list_view, rowTemplate(context, widgetId));
        return views;
    }

    /** The intent a row's tap fills in: it must be mutable on Android 12 and later. */
    private static PendingIntent rowTemplate(Context context, int widgetId) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("cashflow://widget/goals"));
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
        return PendingIntent.getActivity(context, LIST_REQUEST_BASE + widgetId, intent, flags);
    }
}
