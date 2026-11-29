package io.github.tiagorocha94.cashflow;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class TotalsWidgetProvider extends AppWidgetProvider {

    static final String EXPENSE_LABEL = "totals_expense_label";
    static final String INCOME_LABEL = "totals_income_label";
    static final String BALANCE_LABEL = "totals_balance_label";
    static final String TOTALS_MONTH = "totals_month";
    static final String EXPENSE_TOTAL = "totals_expense";
    static final String INCOME_TOTAL = "totals_income";
    static final String BALANCE_TOTAL = "totals_balance";
    static final String COMPARISON = "totals_comparison";
    static final String HIDDEN = "totals_hidden";
    static final String EXPENSE_REAL = "totals_expense_real";
    static final String INCOME_REAL = "totals_income_real";
    static final String BALANCE_REAL = "totals_balance_real";
    static final String BALANCE_SIGN_REAL = "totals_balance_sign_real";
    static final String COMPARISON_REAL = "totals_comparison_real";
    static final String REVEAL = "totals";
    static final String BALANCE_SIGN = "totals_balance_sign";
    static final String EXPENSE_ACTION_DESCRIPTION = "totals_expense_action_description";
    static final String INCOME_ACTION_DESCRIPTION = "totals_income_action_description";

    /**
     * The date or time zone changed: the month may have too, and the amounts shown belong to
     * the month the app last sent, so draw the widget again.
     */
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (WidgetReveal.ACTION_TOGGLE.equals(action)) {
            int widgetId = intent.getIntExtra(WidgetReveal.EXTRA_WIDGET_ID, 0);
            WidgetReveal.toggle(
                context,
                context.getSharedPreferences(QuickAddWidgetProvider.PREFERENCES, Context.MODE_PRIVATE),
                TotalsWidgetProvider.class,
                REVEAL,
                widgetId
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

    /** The widget was resized: the layout may need to change (full or compact). */
    @Override
    public void onAppWidgetOptionsChanged(
        Context context,
        AppWidgetManager manager,
        int widgetId,
        Bundle options
    ) {
        manager.updateAppWidget(widgetId, views(context, widgetId, options));
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) {
            manager.updateAppWidget(
                widgetId,
                views(context, widgetId, manager.getAppWidgetOptions(widgetId))
            );
        }
    }

    /** A widget this high (two launcher rows) shows the cards; a lower one is the compact strip. */
    static final int FULL_MIN_HEIGHT_DP = 110;

    /** The layout for a height in dp; a launcher that has not said a height gets the full one. */
    static int layoutFor(int heightDp) {
        return heightDp > 0 && heightDp < FULL_MIN_HEIGHT_DP
            ? R.layout.widget_monthly_totals_compact
            : R.layout.widget_monthly_totals;
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, TotalsWidgetProvider.class);
        int[] widgetIds = manager.getAppWidgetIds(provider);
        if (widgetIds.length > 0) {
            new TotalsWidgetProvider().onUpdate(context, manager, widgetIds);
        }
    }

    private static RemoteViews views(Context context, int widgetId, Bundle options) {
        SharedPreferences preferences = context.getSharedPreferences(
            QuickAddWidgetProvider.PREFERENCES,
            Context.MODE_PRIVATE
        );
        boolean dark = QuickAddWidgetProvider.isDark(
            context,
            preferences.getString(QuickAddWidgetProvider.THEME, "system")
        );
        String current = monthKey(System.currentTimeMillis());
        int textColor = WidgetPalette.text(dark);
        int accent = WidgetPalette.accent(
            preferences.getString(QuickAddWidgetProvider.ACCENT, "green"),
            dark
        );
        int mutedColor = WidgetPalette.muted(dark);

        int heightDp = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        RemoteViews views = new RemoteViews(context.getPackageName(), layoutFor(heightDp));
        views.setInt(
            R.id.totals_root,
            "setBackgroundResource",
            dark ? R.drawable.widget_surface_dark : R.drawable.widget_surface_light
        );
        views.setInt(R.id.totals_accent, "setBackgroundColor", accent);
        views.setInt(
            R.id.expense_card,
            "setBackgroundResource",
            dark ? R.drawable.widget_expense_dark : R.drawable.widget_expense_light
        );
        views.setInt(
            R.id.income_card,
            "setBackgroundResource",
            dark ? R.drawable.widget_income_dark : R.drawable.widget_income_light
        );

        views.setTextViewText(R.id.totals_month_label, currentMonthLabel(preferences));
        views.setTextViewText(
            R.id.expense_total_label,
            preferences.getString(
                EXPENSE_LABEL,
                context.getString(R.string.widget_expenses)
            )
        );
        views.setTextViewText(
            R.id.income_total_label,
            preferences.getString(
                INCOME_LABEL,
                context.getString(R.string.widget_incomes)
            )
        );
        views.setTextViewText(
            R.id.balance_total_label,
            preferences.getString(
                BALANCE_LABEL,
                context.getString(R.string.widget_balance)
            )
        );
        // While Hide amounts is on, the eye shows the real amounts for a moment (see WidgetReveal).
        boolean stale = isStale(preferences.getString(TOTALS_MONTH, null), current);
        boolean hiddenSetting = preferences.getBoolean(HIDDEN, false) && !stale;
        boolean revealed = hiddenSetting && WidgetReveal.revealed(preferences, REVEAL, widgetId);
        views.setTextViewText(
            R.id.expense_total,
            amount(context, preferences, revealed ? EXPENSE_REAL : EXPENSE_TOTAL, current)
        );
        views.setTextViewText(
            R.id.income_total,
            amount(context, preferences, revealed ? INCOME_REAL : INCOME_TOTAL, current)
        );
        views.setTextViewText(
            R.id.balance_total,
            amount(context, preferences, revealed ? BALANCE_REAL : BALANCE_TOTAL, current)
        );
        views.setViewVisibility(R.id.totals_eye, hiddenSetting ? View.VISIBLE : View.GONE);
        views.setImageViewResource(
            R.id.totals_eye,
            revealed ? R.drawable.widget_eye_off : R.drawable.widget_eye
        );
        views.setInt(R.id.totals_eye, "setColorFilter", mutedColor);
        views.setContentDescription(
            R.id.totals_eye,
            context.getString(revealed ? R.string.widget_hide_amounts : R.string.widget_show_amounts)
        );
        views.setOnClickPendingIntent(
            R.id.totals_eye,
            WidgetReveal.toggleIntent(context, TotalsWidgetProvider.class, widgetId)
        );
        // Under the balance: the comparison with the month before, or, when the amounts belong to
        // another month, a hint to open the app. The comparison goes with its month's amounts.
        String line = stale
            ? context.getString(R.string.widget_totals_stale)
            : preferences.getString(revealed ? COMPARISON_REAL : COMPARISON, "");
        views.setTextViewText(R.id.totals_compare, line);
        views.setTextColor(R.id.totals_compare, mutedColor);
        views.setViewVisibility(R.id.totals_compare, line.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextColor(R.id.totals_title, textColor);
        views.setTextColor(R.id.totals_month_label, accent);
        views.setTextColor(R.id.expense_total_label, mutedColor);
        views.setTextColor(R.id.income_total_label, mutedColor);
        views.setTextColor(R.id.balance_total_label, mutedColor);
        views.setTextColor(R.id.expense_total, WidgetPalette.expense(dark));
        views.setTextColor(R.id.income_total, WidgetPalette.income(dark));
        views.setTextColor(
            R.id.balance_total,
            WidgetPalette.balance(
                preferences.getString(revealed ? BALANCE_SIGN_REAL : BALANCE_SIGN, "none"),
                dark
            )
        );
        views.setInt(
            R.id.expense_plus_background,
            "setBackgroundResource",
            dark ? R.drawable.widget_expense_icon_dark : R.drawable.widget_expense_icon_light
        );
        views.setInt(
            R.id.income_plus_background,
            "setBackgroundResource",
            dark ? R.drawable.widget_income_icon_dark : R.drawable.widget_income_icon_light
        );
        int iconColor = WidgetPalette.iconInk(dark);
        views.setInt(R.id.expense_plus, "setColorFilter", iconColor);
        views.setInt(R.id.income_plus, "setColorFilter", iconColor);

        views.setContentDescription(
            R.id.expense_card,
            preferences.getString(
                EXPENSE_ACTION_DESCRIPTION,
                context.getString(R.string.widget_add_expense)
            )
        );
        views.setContentDescription(
            R.id.income_card,
            preferences.getString(
                INCOME_ACTION_DESCRIPTION,
                context.getString(R.string.widget_add_income)
            )
        );
        // Everything that is not a card (the title, the month, the balance) opens the app.
        views.setOnClickPendingIntent(R.id.totals_root, QuickAddWidgetProvider.openAppIntent(context, widgetId));
        views.setOnClickPendingIntent(
            R.id.expense_card,
            QuickAddWidgetProvider.actionIntent(context, widgetId, "add-expense", 0)
        );
        views.setOnClickPendingIntent(
            R.id.income_card,
            QuickAddWidgetProvider.actionIntent(context, widgetId, "add-income", 1)
        );
        return views;
    }

    /** The amount the app sent, or the placeholder when it was sent for another month. */
    private static String amount(
        Context context,
        SharedPreferences preferences,
        String key,
        String current
    ) {
        String placeholder = context.getString(R.string.widget_total_placeholder);
        if (isStale(preferences.getString(TOTALS_MONTH, null), current)) return placeholder;
        return preferences.getString(key, placeholder);
    }

    /** True when the amounts belong to a month other than the current one (or to none). */
    static boolean isStale(String amountsMonth, String currentMonth) {
        return amountsMonth == null || !amountsMonth.equals(currentMonth);
    }

    /** The month of a moment as the app writes it: YYYY-MM. */
    static String monthKey(long millis) {
        return new SimpleDateFormat("yyyy-MM", Locale.ROOT).format(new Date(millis));
    }

    private static String currentMonthLabel(SharedPreferences preferences) {
        boolean portuguese = WidgetText.isPortuguese(
            preferences.getString(QuickAddWidgetProvider.LANGUAGE, null),
            Locale.getDefault().getLanguage()
        );
        return WidgetText.monthLabel(System.currentTimeMillis(), portuguese);
    }
}
