package io.github.tiagorocha94.cashflow;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Bundle;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Locale;

public class QuickAddWidgetProvider extends AppWidgetProvider {

    static final String PREFERENCES = "cashflow_widget";
    static final String THEME = "theme";
    static final String ACCENT = "accent";
    static final String LANGUAGE = "language";
    static final String EXPENSE_LABEL = "expense_label";
    static final String INCOME_LABEL = "income_label";
    /** Request codes of the "open the app" intents, apart from the action ones (widgetId * 2 + n). */
    private static final int OPEN_APP_REQUEST_BASE = 0x10000000;
    private static final int GOALS_REQUEST_BASE = 0x20000000;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) {
            manager.updateAppWidget(
                widgetId,
                views(context, widgetId, manager.getAppWidgetOptions(widgetId))
            );
        }
    }

    /** The widget was resized: the layout may need to change (wide, tall or square). */
    @Override
    public void onAppWidgetOptionsChanged(
        Context context,
        AppWidgetManager manager,
        int widgetId,
        Bundle options
    ) {
        manager.updateAppWidget(widgetId, views(context, widgetId, options));
    }

    /**
     * The layout for a size in dp: one column wide stacks the two buttons with no title; two or
     * more columns and one row high puts them side by side under the title; taller than that
     * stacks them under the title.
     */
    static int layoutFor(int widthDp, int heightDp) {
        if (widthDp < TITLE_MIN_WIDTH_DP) return R.layout.widget_quick_add_tall;
        return heightDp < STACKED_MIN_HEIGHT_DP
            ? R.layout.widget_quick_add
            : R.layout.widget_quick_add_square;
    }

    /** A widget this high (two launcher rows) stacks its buttons. */
    static final int STACKED_MIN_HEIGHT_DP = 110;
    /** A widget narrower than this (one launcher column) has no title and stacks its buttons. */
    static final int TITLE_MIN_WIDTH_DP = 110;

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, QuickAddWidgetProvider.class);
        int[] widgetIds = manager.getAppWidgetIds(provider);
        if (widgetIds.length > 0) {
            new QuickAddWidgetProvider().onUpdate(context, manager, widgetIds);
        }
    }

    private static RemoteViews views(Context context, int widgetId, Bundle options) {
        SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        boolean dark = isDark(context, preferences.getString(THEME, "system"));
        boolean portuguese = WidgetText.isPortuguese(
            preferences.getString(LANGUAGE, null),
            Locale.getDefault().getLanguage()
        );
        String expenseLabel = preferences.getString(
            EXPENSE_LABEL,
            context.getString(portuguese ? R.string.widget_expense_pt : R.string.widget_expense)
        );
        String incomeLabel = preferences.getString(
            INCOME_LABEL,
            context.getString(portuguese ? R.string.widget_income_pt : R.string.widget_income)
        );
        String accent = preferences.getString(ACCENT, "green");

        int widthDp = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int heightDp = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        // Before the launcher says a size, draw the usual two-by-one.
        if (widthDp == 0 || heightDp == 0) {
            widthDp = TITLE_MIN_WIDTH_DP;
            heightDp = 0;
        }
        int layout = layoutFor(widthDp, heightDp);
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        views.setInt(
            R.id.widget_root,
            "setBackgroundResource",
            dark ? R.drawable.widget_surface_dark : R.drawable.widget_surface_light
        );
        views.setInt(R.id.widget_accent, "setBackgroundColor", WidgetPalette.accent(accent, dark));
        views.setInt(
            R.id.expense_action,
            "setBackgroundResource",
            dark ? R.drawable.widget_expense_dark : R.drawable.widget_expense_light
        );
        views.setInt(
            R.id.income_action,
            "setBackgroundResource",
            dark ? R.drawable.widget_income_dark : R.drawable.widget_income_light
        );
        views.setInt(
            R.id.expense_icon_background,
            "setBackgroundResource",
            dark ? R.drawable.widget_expense_icon_dark : R.drawable.widget_expense_icon_light
        );
        views.setInt(
            R.id.income_icon_background,
            "setBackgroundResource",
            dark ? R.drawable.widget_income_icon_dark : R.drawable.widget_income_icon_light
        );
        if (layout == R.layout.widget_quick_add_tall) {
            // One cell high as well: icons only, there is no room for the words.
            int labelVisibility = heightDp < STACKED_MIN_HEIGHT_DP ? View.GONE : View.VISIBLE;
            views.setViewVisibility(R.id.expense_label, labelVisibility);
            views.setViewVisibility(R.id.income_label, labelVisibility);
        }
        int iconColor = WidgetPalette.iconInk(dark);
        views.setInt(R.id.expense_icon, "setColorFilter", iconColor);
        views.setInt(R.id.income_icon, "setColorFilter", iconColor);
        views.setTextViewText(R.id.expense_label, expenseLabel);
        views.setTextViewText(R.id.income_label, incomeLabel);
        int textColor = WidgetPalette.text(dark);
        views.setTextColor(R.id.widget_title, textColor);
        views.setTextColor(R.id.expense_label, textColor);
        views.setTextColor(R.id.income_label, textColor);
        views.setContentDescription(R.id.expense_action, expenseLabel);
        views.setContentDescription(R.id.income_action, incomeLabel);
        views.setOnClickPendingIntent(R.id.widget_root, openAppIntent(context, widgetId));
        views.setOnClickPendingIntent(
            R.id.expense_action,
            actionIntent(context, widgetId, "add-expense", 0)
        );
        views.setOnClickPendingIntent(
            R.id.income_action,
            actionIntent(context, widgetId, "add-income", 1)
        );
        return views;
    }

    static boolean isDark(Context context, String theme) {
        if ("dark".equals(theme)) return true;
        if ("light".equals(theme)) return false;
        int mode = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Opens Cashflow as it was, for a tap on the part of a widget that is not an action. */
    static PendingIntent openAppIntent(Context context, int widgetId) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_MAIN);
        intent.addCategory(Intent.CATEGORY_LAUNCHER);
        return PendingIntent.getActivity(
            context,
            OPEN_APP_REQUEST_BASE + widgetId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    /** Opens the Goals page, for a tap on a Goals widget. */
    static PendingIntent goalsIntent(Context context, int widgetId) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("cashflow://widget/goals"));
        return PendingIntent.getActivity(
            context,
            GOALS_REQUEST_BASE + widgetId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    static PendingIntent actionIntent(Context context, int widgetId, String path, int actionIndex) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("cashflow://widget/" + path));
        int requestCode = widgetId * 2 + actionIndex;
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
