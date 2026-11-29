package io.github.tiagorocha94.cashflow;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import org.json.JSONArray;
import org.json.JSONObject;

/** Feeds the Goals list widget its rows, one per active goal, from the goals the app last sent. */
public class GoalsListService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Factory(
            getApplicationContext(),
            intent.getIntExtra(android.appwidget.AppWidgetManager.EXTRA_APPWIDGET_ID, 0)
        );
    }

    private static final class Factory implements RemoteViewsFactory {

        private final Context context;
        private final int widgetId;
        private JSONArray rows = new JSONArray();

        Factory(Context context, int widgetId) {
            this.context = context;
            this.widgetId = widgetId;
        }

        @Override
        public void onCreate() {}

        /** Called again when the widget is told its data changed. */
        @Override
        public void onDataSetChanged() {
            JSONObject goals = GoalsListWidgetProvider.payload(preferences());
            JSONArray fresh = goals == null ? null : goals.optJSONArray("rows");
            rows = fresh == null ? new JSONArray() : fresh;
        }

        @Override
        public void onDestroy() {}

        @Override
        public int getCount() {
            return rows.length();
        }

        @Override
        public RemoteViews getViewAt(int position) {
            SharedPreferences preferences = preferences();
            boolean dark = QuickAddWidgetProvider.isDark(
                context,
                preferences.getString(QuickAddWidgetProvider.THEME, "system")
            );
            int accent = WidgetPalette.accent(
                preferences.getString(QuickAddWidgetProvider.ACCENT, "green"),
                dark
            );
            JSONObject row = rows.optJSONObject(position);
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_goals_row);
            if (row == null) return views;
            views.setTextViewText(R.id.goals_row_name, row.optString("name"));
            // While Hide amounts is on, the eye shows the real amounts for a moment.
            JSONObject goals = GoalsListWidgetProvider.payload(preferences);
            boolean revealed = goals != null
                && goals.optBoolean("hidden", false)
                && WidgetReveal.revealed(preferences, GoalsListWidgetProvider.REVEAL, widgetId);
            views.setTextViewText(
                R.id.goals_row_amounts,
                revealed
                    ? row.optString("savedReal") + " / " + row.optString("targetReal")
                    : row.optString("saved") + " / " + row.optString("target")
            );
            views.setTextViewText(R.id.goals_row_ends, row.optString("ends"));
            views.setTextColor(R.id.goals_row_ends, WidgetPalette.muted(dark));
            views.setTextColor(R.id.goals_row_name, WidgetPalette.text(dark));
            views.setTextColor(R.id.goals_row_amounts, WidgetPalette.muted(dark));
            views.setImageViewBitmap(
                R.id.goals_row_bar,
                GoalsBar.drawSmall(row.optInt("progressPct", 0), accent, dark ? 0xFF2A3743 : 0xFFD5DCE2)
            );
            // A tap on a row opens Goals, through the template the provider set on the list.
            views.setOnClickFillInIntent(R.id.goals_row_root, new Intent());
            return views;
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public int getViewTypeCount() {
            return 1;
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public boolean hasStableIds() {
            return false;
        }

        private SharedPreferences preferences() {
            return context.getSharedPreferences(
                QuickAddWidgetProvider.PREFERENCES,
                Context.MODE_PRIVATE
            );
        }
    }
}
