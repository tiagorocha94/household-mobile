package io.github.tiagorocha94.cashflow;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Language choices of the widgets, free of Android classes so they can be unit-tested. */
final class WidgetText {

    private WidgetText() {}

    /**
     * Portuguese when the app was set to it; before the app has said anything, when the phone is.
     */
    static boolean isPortuguese(String savedLanguage, String phoneLanguage) {
        if (savedLanguage != null) return "pt".equals(savedLanguage);
        return "pt".equalsIgnoreCase(phoneLanguage);
    }

    /** "November 2026" or "Novembro 2026": the month's name with a capital, then the year. */
    static String monthLabel(long millis, boolean portuguese) {
        Locale locale = Locale.forLanguageTag(portuguese ? "pt-PT" : "en-GB");
        String label = new SimpleDateFormat("MMMM yyyy", locale).format(new Date(millis));
        return label.substring(0, 1).toUpperCase(locale) + label.substring(1);
    }
}
