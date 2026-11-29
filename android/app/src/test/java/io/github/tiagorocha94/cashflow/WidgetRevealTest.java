package io.github.tiagorocha94.cashflow;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class WidgetRevealTest {

    @Test
    public void aRevealLastsUntilItsEnd() {
        assertTrue(WidgetReveal.isRevealed(2_000L, 1_000L));
        assertFalse(WidgetReveal.isRevealed(1_000L, 1_000L));
        assertFalse(WidgetReveal.isRevealed(0L, 1_000L));
    }

    @Test
    public void eachWidgetHasItsOwnKey() {
        assertEquals("reveal_totals_7", WidgetReveal.key("totals", 7));
        assertNotEquals(WidgetReveal.key("totals", 7), WidgetReveal.key("totals", 8));
        assertNotEquals(WidgetReveal.key("totals", 7), WidgetReveal.key("goals", 7));
    }
}
