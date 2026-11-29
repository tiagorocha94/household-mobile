package io.github.tiagorocha94.cashflow;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import java.util.Calendar;
import java.util.TimeZone;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

public class NotificationScheduleTest {

    private TimeZone originalTimeZone;

    @Before
    public void useUtc() {
        originalTimeZone = TimeZone.getDefault();
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    @After
    public void restoreTimeZone() {
        TimeZone.setDefault(originalTimeZone);
    }

    @Test
    public void pendingReminderUsesLocalNoonAndDoesNotReplayMissedDates() {
        long dueToday = millis(2026, Calendar.NOVEMBER, 5, 12, 0);
        assertEquals(
            millis(2026, Calendar.NOVEMBER, 5, 12, 0),
            PendingSchedule.triggerMillis("2026-11-05", millis(2026, Calendar.NOVEMBER, 4, 9, 0))
        );
        assertEquals(-1, PendingSchedule.triggerMillis("2026-11-04", dueToday));
        assertEquals(-1, PendingSchedule.triggerMillis("2026-11-05", dueToday));
        assertEquals(-1, PendingSchedule.triggerMillis("2026-02-30", dueToday));
    }

    @Test
    public void monthlyPendingDatesKeepTheirOriginalAnchorDay() {
        assertEquals(
            "2026-02-28",
            PendingSchedule.nextDate("monthly", "2026-01-31", "2026-01-31")
        );
        assertEquals(
            "2026-03-31",
            PendingSchedule.nextDate("monthly", "2026-01-31", "2026-02-28")
        );
    }

    @Test
    public void yearlyPendingDatesKeepTheirOriginalMonthAndDay() {
        assertEquals(
            "2029-02-28",
            PendingSchedule.nextDate("yearly", "2024-02-29", "2028-02-29")
        );
    }

    @Test
    public void reschedulingSkipsMissedDatesAndHonorsTheEndDate() {
        assertEquals(
            "2026-03-31",
            PendingSchedule.nextFutureDate(
                "monthly",
                "2026-01-31",
                "2026-01-31",
                null,
                millis(2026, Calendar.MARCH, 1, 9, 0)
            )
        );
        assertEquals(
            null,
            PendingSchedule.nextFutureDate(
                "monthly",
                "2026-01-31",
                "2026-01-31",
                "2026-02-28",
                millis(2026, Calendar.MARCH, 1, 9, 0)
            )
        );
    }

    @Test
    public void automaticNotificationIdsAreUniquePerDateAndSeparateFromPendingIds() {
        int first = PendingSchedule.automaticNotificationId("2026-11-05");
        int second = PendingSchedule.automaticNotificationId("2026-11-06");

        assertNotEquals(first, second);
        assertEquals(0x20000000, first & 0x20000000);
        assertEquals(0, first & 0x40000000);
    }

    private long millis(int year, int month, int day, int hour, int minute) {
        Calendar value = Calendar.getInstance();
        value.clear();
        value.set(year, month, day, hour, minute, 0);
        return value.getTimeInMillis();
    }

    @Test
    public void datedReminderCodesAreStableDistinctAndKeepTheirKind() {
        assertEquals(DatedReminders.requestCode("details"), DatedReminders.requestCode("details"));
        assertNotEquals(
            DatedReminders.requestCode("snapshot-1"),
            DatedReminders.requestCode("snapshot-2")
        );
        assertNotEquals(
            DatedReminders.requestCode("details"),
            DatedReminders.notificationId("details")
        );
        assertEquals(0x60000000, DatedReminders.requestCode("details") & 0xf0000000);
        assertEquals(0x50000000, DatedReminders.notificationId("details") & 0xf0000000);
    }

    @Test
    public void datedReminderLinksMustBeThoseOfTheApp() {
        assertTrue(DatedReminders.validLink("cashflow://reminder/details/2026-11"));
        assertFalse(DatedReminders.validLink("cashflow://reminder/"));
        assertFalse(DatedReminders.validLink("https://reminder/details/2026-11"));
        assertFalse(DatedReminders.validLink(null));
    }

    @Test
    public void datedReminderUsesNoonOfItsDayAndIsNotReplayed() {
        long before = millis(2026, Calendar.NOVEMBER, 14, 9, 0);
        assertEquals(
            millis(2026, Calendar.NOVEMBER, 15, 12, 0),
            PendingSchedule.triggerMillis("2026-11-15", before)
        );
        assertEquals(
            -1,
            PendingSchedule.triggerMillis("2026-11-13", before)
        );
    }
}
