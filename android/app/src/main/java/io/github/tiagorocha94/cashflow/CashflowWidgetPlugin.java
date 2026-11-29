package io.github.tiagorocha94.cashflow;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "CashflowWidget")
public class CashflowWidgetPlugin extends Plugin {

    @PluginMethod
    public void setAppearance(PluginCall call) {
        String theme = call.getString("theme");
        String accent = call.getString("accent");
        String language = call.getString("language");
        String expenseLabel = call.getString("expenseLabel");
        String incomeLabel = call.getString("incomeLabel");

        if (!isOneOf(theme, "system", "light", "dark")) {
            call.reject("A valid widget theme is required");
            return;
        }
        if (!isOneOf(accent, "green", "blue", "purple", "pink")) {
            call.reject("A valid widget accent is required");
            return;
        }
        if (!isOneOf(language, "en", "pt")) {
            call.reject("A valid widget language is required");
            return;
        }
        if (expenseLabel == null || expenseLabel.isEmpty() || incomeLabel == null || incomeLabel.isEmpty()) {
            call.reject("Widget action labels are required");
            return;
        }

        SharedPreferences preferences = getContext().getSharedPreferences(
            QuickAddWidgetProvider.PREFERENCES,
            Context.MODE_PRIVATE
        );
        preferences.edit()
            .putString(QuickAddWidgetProvider.THEME, theme)
            .putString(QuickAddWidgetProvider.ACCENT, accent)
            .putString(QuickAddWidgetProvider.LANGUAGE, language)
            .putString(QuickAddWidgetProvider.EXPENSE_LABEL, expenseLabel)
            .putString(QuickAddWidgetProvider.INCOME_LABEL, incomeLabel)
            .apply();
        QuickAddWidgetProvider.updateAll(getContext());
        TotalsWidgetProvider.updateAll(getContext());
        GoalsListWidgetProvider.updateAll(getContext());
        AccountWidgetProvider.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void setTotals(PluginCall call) {
        String expenseLabel = call.getString("expenseLabel");
        String incomeLabel = call.getString("incomeLabel");
        String balanceLabel = call.getString("balanceLabel");
        String month = call.getString("month");
        String expense = call.getString("expense");
        String income = call.getString("income");
        String balance = call.getString("balance");
        String balanceSign = call.getString("balanceSign");
        String expenseActionDescription = call.getString("expenseActionDescription");
        String incomeActionDescription = call.getString("incomeActionDescription");
        String comparison = call.getString("comparison", "");
        boolean hidden = Boolean.TRUE.equals(call.getBoolean("hidden", false));
        String expenseReal = call.getString("expenseReal", "");
        String incomeReal = call.getString("incomeReal", "");
        String balanceReal = call.getString("balanceReal", "");
        String balanceSignReal = call.getString("balanceSignReal", "none");
        String comparisonReal = call.getString("comparisonReal", "");
        if (
            isEmpty(expenseLabel)
                || isEmpty(incomeLabel)
                || isEmpty(balanceLabel)
                || isEmpty(expense)
                || isEmpty(income)
                || isEmpty(balance)
                || isEmpty(expenseActionDescription)
                || isEmpty(incomeActionDescription)
        ) {
            call.reject("All monthly widget labels and amounts are required");
            return;
        }
        if (!isOneOf(balanceSign, "positive", "negative", "none")) {
            call.reject("A valid balance sign is required");
            return;
        }
        if (month == null || !month.matches("\\d{4}-\\d{2}")) {
            call.reject("The month of the widget totals is required, as YYYY-MM");
            return;
        }

        SharedPreferences preferences = getContext().getSharedPreferences(
            QuickAddWidgetProvider.PREFERENCES,
            Context.MODE_PRIVATE
        );
        // New amounts from the app hide a reveal that is still running.
        if (!expense.equals(preferences.getString(TotalsWidgetProvider.EXPENSE_TOTAL, null))
            || !income.equals(preferences.getString(TotalsWidgetProvider.INCOME_TOTAL, null))
            || hidden != preferences.getBoolean(TotalsWidgetProvider.HIDDEN, false)) {
            WidgetReveal.reset(preferences, TotalsWidgetProvider.REVEAL);
        }
        preferences.edit()
            .putBoolean(TotalsWidgetProvider.HIDDEN, hidden)
            .putString(TotalsWidgetProvider.EXPENSE_REAL, expenseReal)
            .putString(TotalsWidgetProvider.INCOME_REAL, incomeReal)
            .putString(TotalsWidgetProvider.BALANCE_REAL, balanceReal)
            .putString(TotalsWidgetProvider.BALANCE_SIGN_REAL, balanceSignReal)
            .putString(TotalsWidgetProvider.COMPARISON_REAL, comparisonReal)
            .putString(TotalsWidgetProvider.EXPENSE_LABEL, expenseLabel)
            .putString(TotalsWidgetProvider.INCOME_LABEL, incomeLabel)
            .putString(TotalsWidgetProvider.BALANCE_LABEL, balanceLabel)
            .putString(TotalsWidgetProvider.TOTALS_MONTH, month)
            .putString(TotalsWidgetProvider.EXPENSE_TOTAL, expense)
            .putString(TotalsWidgetProvider.INCOME_TOTAL, income)
            .putString(TotalsWidgetProvider.BALANCE_TOTAL, balance)
            .putString(TotalsWidgetProvider.BALANCE_SIGN, balanceSign)
            .putString(TotalsWidgetProvider.EXPENSE_ACTION_DESCRIPTION, expenseActionDescription)
            .putString(TotalsWidgetProvider.INCOME_ACTION_DESCRIPTION, incomeActionDescription)
            .putString(TotalsWidgetProvider.COMPARISON, comparison)
            .apply();
        TotalsWidgetProvider.updateAll(getContext());
        call.resolve();
    }

    /** Keeps the goals the widgets show: the JSON the app built, drawn as it is. */
    @PluginMethod
    public void setGoals(PluginCall call) {
        String payload = call.getString("payload");
        if (isEmpty(payload)) {
            call.reject("The goals payload is required");
            return;
        }
        try {
            new org.json.JSONObject(payload);
        } catch (org.json.JSONException error) {
            call.reject("The goals payload is not valid JSON");
            return;
        }
        SharedPreferences preferences = getContext().getSharedPreferences(
            QuickAddWidgetProvider.PREFERENCES,
            Context.MODE_PRIVATE
        );
        // New goals from the app hide a reveal that is still running.
        if (!payload.equals(preferences.getString(GOALS_PAYLOAD, null))) {
            WidgetReveal.reset(preferences, GoalsListWidgetProvider.REVEAL);
        }
        preferences.edit().putString(GOALS_PAYLOAD, payload).apply();
        GoalsListWidgetProvider.updateAll(getContext());
        call.resolve();
    }

    /** Keeps what the account widget shows: the JSON the app built, drawn as it is. */
    @PluginMethod
    public void setAccount(PluginCall call) {
        String payload = call.getString("payload");
        if (isEmpty(payload)) {
            call.reject("The account payload is required");
            return;
        }
        try {
            new org.json.JSONObject(payload);
        } catch (org.json.JSONException error) {
            call.reject("The account payload is not valid JSON");
            return;
        }
        SharedPreferences preferences = getContext().getSharedPreferences(
            QuickAddWidgetProvider.PREFERENCES,
            Context.MODE_PRIVATE
        );
        // A new figure from the app hides a reveal that is still running.
        if (!payload.equals(preferences.getString(ACCOUNT_PAYLOAD, null))) {
            WidgetReveal.reset(preferences, AccountWidgetProvider.REVEAL);
        }
        preferences.edit().putString(ACCOUNT_PAYLOAD, payload).apply();
        AccountWidgetProvider.updateAll(getContext());
        call.resolve();
    }

    /** The preferences key of what the account widget shows. */
    public static final String ACCOUNT_PAYLOAD = "account_payload";

    /** The preferences key of the goals the widgets show. */
    public static final String GOALS_PAYLOAD = "goals_payload";

    private boolean isEmpty(String value) {
        return value == null || value.isEmpty();
    }

    private boolean isOneOf(String value, String... allowed) {
        if (value == null) return false;
        for (String candidate : allowed) {
            if (candidate.equals(value)) return true;
        }
        return false;
    }
}
