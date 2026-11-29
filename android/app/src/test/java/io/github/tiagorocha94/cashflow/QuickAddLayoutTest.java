package io.github.tiagorocha94.cashflow;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class QuickAddLayoutTest {

    @Test
    public void twoByOneKeepsTheButtonsSideBySide() {
        assertEquals(R.layout.widget_quick_add, QuickAddWidgetProvider.layoutFor(180, 70));
    }

    @Test
    public void oneColumnStacksWithoutATitle() {
        assertEquals(R.layout.widget_quick_add_tall, QuickAddWidgetProvider.layoutFor(70, 160));
        assertEquals(R.layout.widget_quick_add_tall, QuickAddWidgetProvider.layoutFor(70, 70));
    }

    @Test
    public void twoRowsStackWithTheTitle() {
        assertEquals(R.layout.widget_quick_add_square, QuickAddWidgetProvider.layoutFor(180, 160));
    }
}
