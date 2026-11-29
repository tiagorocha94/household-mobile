package io.github.tiagorocha94.cashflow;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Calendar;
import org.junit.Test;

public class WidgetTextTest {

    private static long on(int year, int month, int day) {
        Calendar calendar = Calendar.getInstance();
        calendar.clear();
        calendar.set(year, month, day, 12, 0, 0);
        return calendar.getTimeInMillis();
    }

    @Test
    public void theAppsChoiceWinsOverThePhone() {
        assertTrue(WidgetText.isPortuguese("pt", "en"));
        assertFalse(WidgetText.isPortuguese("en", "pt"));
    }

    @Test
    public void beforeTheAppSaysAnythingThePhoneDecides() {
        assertTrue(WidgetText.isPortuguese(null, "pt"));
        assertTrue(WidgetText.isPortuguese(null, "PT"));
        assertFalse(WidgetText.isPortuguese(null, "fr"));
    }

    @Test
    public void theMonthIsNamedWithACapitalInBothLanguages() {
        assertEquals("November 2026", WidgetText.monthLabel(on(2026, Calendar.NOVEMBER, 7), false));
        assertEquals("Novembro 2026", WidgetText.monthLabel(on(2026, Calendar.NOVEMBER, 7), true));
        assertEquals("March 2027", WidgetText.monthLabel(on(2027, Calendar.MARCH, 1), false));
        assertEquals("Março 2027", WidgetText.monthLabel(on(2027, Calendar.MARCH, 1), true));
    }
}
