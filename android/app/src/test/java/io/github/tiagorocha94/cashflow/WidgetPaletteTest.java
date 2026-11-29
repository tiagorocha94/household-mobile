package io.github.tiagorocha94.cashflow;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import org.junit.Test;

public class WidgetPaletteTest {

    private static final double READABLE = 4.5;
    private static final String[] ACCENTS = {"green", "blue", "purple", "pink"};

    private static double luminance(int argb) {
        double[] channels = {(argb >> 16) & 0xFF, (argb >> 8) & 0xFF, argb & 0xFF};
        for (int i = 0; i < 3; i++) {
            double c = channels[i] / 255.0;
            channels[i] = c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        }
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    }

    private static double contrast(int a, int b) {
        double la = luminance(a);
        double lb = luminance(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }

    private static void assertReadable(String what, int ink, int background) {
        double ratio = contrast(ink, background);
        assertTrue(what + " has contrast " + ratio + ", needs " + READABLE, ratio >= READABLE);
    }

    @Test
    public void textIsReadableOnTheSurface() {
        for (boolean dark : new boolean[] {false, true}) {
            int surface = WidgetPalette.surface(dark);
            assertReadable("text, dark=" + dark, WidgetPalette.text(dark), surface);
            assertReadable("muted, dark=" + dark, WidgetPalette.muted(dark), surface);
        }
    }

    @Test
    public void everyAccentIsReadableOnTheSurface() {
        for (boolean dark : new boolean[] {false, true}) {
            for (String accent : ACCENTS) {
                assertReadable(
                    accent + ", dark=" + dark,
                    WidgetPalette.accent(accent, dark),
                    WidgetPalette.surface(dark)
                );
            }
        }
    }

    @Test
    public void amountsAndLabelsAreReadableOnTheirCards() {
        assertReadable("expense", WidgetPalette.expense(false), WidgetPalette.EXPENSE_CARD_LIGHT);
        assertReadable("expense dark", WidgetPalette.expense(true), WidgetPalette.EXPENSE_CARD_DARK);
        assertReadable("income", WidgetPalette.income(false), WidgetPalette.INCOME_CARD_LIGHT);
        assertReadable("income dark", WidgetPalette.income(true), WidgetPalette.INCOME_CARD_DARK);
        assertReadable("muted on expense", WidgetPalette.muted(false), WidgetPalette.EXPENSE_CARD_LIGHT);
        assertReadable("muted on expense dark", WidgetPalette.muted(true), WidgetPalette.EXPENSE_CARD_DARK);
        assertReadable("muted on income", WidgetPalette.muted(false), WidgetPalette.INCOME_CARD_LIGHT);
        assertReadable("muted on income dark", WidgetPalette.muted(true), WidgetPalette.INCOME_CARD_DARK);
    }

    @Test
    public void theBalanceIsReadableWhateverItsColour() {
        for (boolean dark : new boolean[] {false, true}) {
            for (String sign : new String[] {"positive", "negative", "none"}) {
                assertReadable(
                    "balance " + sign + ", dark=" + dark,
                    WidgetPalette.balance(sign, dark),
                    WidgetPalette.surface(dark)
                );
            }
        }
    }

    @Test
    public void thePlusIsReadableOnItsRoundIcon() {
        assertReadable("plus on expense", WidgetPalette.iconInk(false), WidgetPalette.expense(false));
        assertReadable("plus on expense dark", WidgetPalette.iconInk(true), WidgetPalette.expense(true));
        assertReadable("plus on income", WidgetPalette.iconInk(false), WidgetPalette.income(false));
        assertReadable("plus on income dark", WidgetPalette.iconInk(true), WidgetPalette.income(true));
    }

    @Test
    public void aGainIsGreenALossIsRedAndZeroIsPlain() {
        assertEquals(WidgetPalette.income(false), WidgetPalette.balance("positive", false));
        assertEquals(WidgetPalette.expense(true), WidgetPalette.balance("negative", true));
        assertEquals(WidgetPalette.text(false), WidgetPalette.balance("none", false));
        assertEquals(WidgetPalette.text(true), WidgetPalette.balance(null, true));
    }

    @Test
    public void anUnknownAccentIsGreen() {
        assertEquals(WidgetPalette.accent("green", false), WidgetPalette.accent("teal", false));
        assertEquals(WidgetPalette.accent("green", true), WidgetPalette.accent(null, true));
    }

    /** The cards and surfaces in res/drawable use the same numbers as the palette. */
    @Test
    public void theDrawablesMatchThePalette() throws Exception {
        assertDrawableHas("widget_surface_light", WidgetPalette.SURFACE_LIGHT);
        assertDrawableHas("widget_surface_dark", WidgetPalette.SURFACE_DARK);
        assertDrawableHas("widget_expense_light", WidgetPalette.EXPENSE_CARD_LIGHT);
        assertDrawableHas("widget_expense_dark", WidgetPalette.EXPENSE_CARD_DARK);
        assertDrawableHas("widget_income_light", WidgetPalette.INCOME_CARD_LIGHT);
        assertDrawableHas("widget_income_dark", WidgetPalette.INCOME_CARD_DARK);
        assertDrawableHas("widget_expense_icon_light", WidgetPalette.expense(false));
        assertDrawableHas("widget_expense_icon_dark", WidgetPalette.expense(true));
        assertDrawableHas("widget_income_icon_light", WidgetPalette.income(false));
        assertDrawableHas("widget_income_icon_dark", WidgetPalette.income(true));
    }

    /** The surfaces are a little see-through (an alpha byte in front): only the colour is compared. */
    private static void assertDrawableHas(String name, int argb) throws Exception {
        String xml = new String(
            Files.readAllBytes(Paths.get("src/main/res/drawable/" + name + ".xml")),
            StandardCharsets.UTF_8
        ).toLowerCase();
        String rgb = String.format("%06x", argb & 0xFFFFFF);
        assertTrue(name + " should use #" + rgb, xml.contains(rgb));
    }
}
