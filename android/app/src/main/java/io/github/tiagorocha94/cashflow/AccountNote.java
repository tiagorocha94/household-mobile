package io.github.tiagorocha94.cashflow;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** How old the account balance on the widget is, worded; free of Android classes so it can be tested. */
final class AccountNote {

    private AccountNote() {}

    /**
     * "Updated today", "Updated yesterday" or "Updated N days ago". The days are counted on the
     * calendar (a figure read last night is "yesterday" this morning). An unknown or future day
     * counts as today. {@code daysAgo} holds the placeholder {days}.
     */
    static String age(
        String readDay,
        long nowMillis,
        String updatedToday,
        String updatedYesterday,
        String updatedDaysAgo
    ) {
        if (readDay == null || readDay.isEmpty()) return "";
        long days = daysBetween(readDay, nowMillis);
        if (days <= 0) return updatedToday;
        if (days == 1) return updatedYesterday;
        return updatedDaysAgo.replace("{days}", String.valueOf(days));
    }

    /** A read this many days old or more is called old, not given an age. */
    static final int OLD_AFTER_DAYS = 7;

    /**
     * The line under the goals: their age, or {@code old} once the read is a week old or more.
     * Empty when no day is known.
     */
    static String goalsFooter(
        String readDay,
        long nowMillis,
        String updatedToday,
        String updatedYesterday,
        String updatedDaysAgo,
        String old
    ) {
        if (readDay == null || readDay.isEmpty()) return "";
        if (daysBetween(readDay, nowMillis) >= OLD_AFTER_DAYS) return old;
        return age(readDay, nowMillis, updatedToday, updatedYesterday, updatedDaysAgo);
    }

    /** Whole calendar days from {@code readDay} (YYYY-MM-DD) to the day of {@code nowMillis}. */
    static long daysBetween(String readDay, long nowMillis) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        format.setLenient(false);
        try {
            Date read = format.parse(readDay);
            Date today = format.parse(format.format(new Date(nowMillis)));
            if (read == null || today == null) return 0;
            return Math.round((today.getTime() - read.getTime()) / 86400000.0);
        } catch (ParseException error) {
            return 0;
        }
    }
}
