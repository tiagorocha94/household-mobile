package io.github.tiagorocha94.cashflow;

import static org.junit.Assert.assertEquals;

import java.util.Calendar;
import org.junit.Test;

public class AccountNoteTest {

    private static long on(int year, int month, int day, int hour) {
        Calendar calendar = Calendar.getInstance();
        calendar.clear();
        calendar.set(year, month, day, hour, 0, 0);
        return calendar.getTimeInMillis();
    }

    private static String age(String readDay, long now) {
        return AccountNote.age(readDay, now, "today", "yesterday", "{days} days ago");
    }

    @Test
    public void aFigureReadTodayOrInTheFutureIsToday() {
        long now = on(2026, Calendar.NOVEMBER, 16, 9);
        assertEquals("today", age("2026-11-16", now));
        assertEquals("today", age("2026-11-20", now));
    }

    @Test
    public void daysAreCountedOnTheCalendar() {
        assertEquals("yesterday", age("2026-11-15", on(2026, Calendar.NOVEMBER, 16, 0)));
        assertEquals("9 days ago", age("2026-11-07", on(2026, Calendar.NOVEMBER, 16, 23)));
    }

    @Test
    public void unknownDaysSayNothingOrToday() {
        long now = on(2026, Calendar.NOVEMBER, 16, 9);
        assertEquals("", age("", now));
        assertEquals("", age(null, now));
        assertEquals("today", age("not a day", now));
    }

    @Test
    public void goalsSayTheirAgeAndAreOldAfterAWeek() {
        long now = on(2026, Calendar.NOVEMBER, 16, 9);
        assertEquals(
            "2 days ago",
            AccountNote.goalsFooter("2026-11-14", now, "today", "yesterday", "{days} days ago", "old")
        );
        assertEquals(
            "6 days ago",
            AccountNote.goalsFooter("2026-11-10", now, "today", "yesterday", "{days} days ago", "old")
        );
        assertEquals(
            "old",
            AccountNote.goalsFooter("2026-11-09", now, "today", "yesterday", "{days} days ago", "old")
        );
        assertEquals("", AccountNote.goalsFooter("", now, "today", "yesterday", "{days} days ago", "old"));
    }
}
