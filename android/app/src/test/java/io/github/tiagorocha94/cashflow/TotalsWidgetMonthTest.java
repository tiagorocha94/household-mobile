package io.github.tiagorocha94.cashflow;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Calendar;
import java.util.TimeZone;
import org.junit.Test;

public class TotalsWidgetMonthTest {

    @Test
    public void aLowWidgetIsTheCompactStripAndOtherwiseTheFullOne() {
        assertEquals(R.layout.widget_monthly_totals_compact, TotalsWidgetProvider.layoutFor(70));
        assertEquals(R.layout.widget_monthly_totals, TotalsWidgetProvider.layoutFor(160));
        assertEquals(R.layout.widget_monthly_totals, TotalsWidgetProvider.layoutFor(0));
    }

    @Test
    public void amountsOfTheCurrentMonthAreNotStale() {
        assertFalse(TotalsWidgetProvider.isStale("2026-11", "2026-11"));
    }

    @Test
    public void amountsOfAnotherMonthAreStale() {
        assertTrue(TotalsWidgetProvider.isStale("2026-10", "2026-11"));
        assertTrue(TotalsWidgetProvider.isStale("2025-11", "2026-11"));
    }

    @Test
    public void amountsThatWereNeverSentAreStale() {
        assertTrue(TotalsWidgetProvider.isStale(null, "2026-11"));
    }

    @Test
    public void theMonthKeyIsYearAndZeroPaddedMonth() {
        Calendar calendar = Calendar.getInstance(TimeZone.getDefault());
        calendar.clear();
        calendar.set(2026, Calendar.MARCH, 15, 12, 0, 0);
        assertEquals("2026-03", TotalsWidgetProvider.monthKey(calendar.getTimeInMillis()));
        calendar.set(2026, Calendar.DECEMBER, 31, 23, 59, 59);
        assertEquals("2026-12", TotalsWidgetProvider.monthKey(calendar.getTimeInMillis()));
    }
}
