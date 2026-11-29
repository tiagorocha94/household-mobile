package io.github.tiagorocha94.cashflow;

/**
 * The colours of the home-screen widgets, in one place. They are plain ARGB numbers (no
 * Android classes) so a unit test can check their contrast. The accents and the money colours
 * match the app's (src/app.css); the surfaces and cards match the drawables in res/drawable.
 */
final class WidgetPalette {

    private WidgetPalette() {}

    // What the widgets are drawn on.
    static final int SURFACE_LIGHT = 0xFFF3F5F7;
    static final int SURFACE_DARK = 0xFF101820;
    static final int EXPENSE_CARD_LIGHT = 0xFFFAEEEC;
    static final int EXPENSE_CARD_DARK = 0xFF3C292A;
    static final int INCOME_CARD_LIGHT = 0xFFEAF4EF;
    static final int INCOME_CARD_DARK = 0xFF20362F;

    static int surface(boolean dark) {
        return dark ? SURFACE_DARK : SURFACE_LIGHT;
    }

    static int text(boolean dark) {
        return dark ? 0xFFE6EBEF : 0xFF15202B;
    }

    static int muted(boolean dark) {
        return dark ? 0xFF93A1AD : 0xFF5D6B78;
    }

    static int expense(boolean dark) {
        return dark ? 0xFFE0806E : 0xFFA8402F;
    }

    static int income(boolean dark) {
        return dark ? 0xFF4CC194 : 0xFF1D7A55;
    }

    /** The plus sign on the round expense/income icons. */
    static int iconInk(boolean dark) {
        return dark ? 0xFF101820 : 0xFFFFFFFF;
    }

    /** Green for a gain, red for a loss, the plain text colour for zero or hidden amounts. */
    static int balance(String sign, boolean dark) {
        if ("positive".equals(sign)) return income(dark);
        if ("negative".equals(sign)) return expense(dark);
        return text(dark);
    }

    /** The accent the person chose in Settings; green when the name is not known. */
    static int accent(String name, boolean dark) {
        switch (name == null ? "" : name) {
            case "blue":
                return dark ? 0xFF6CB0F2 : 0xFF1F5FAE;
            case "purple":
                return dark ? 0xFFB79CF0 : 0xFF6A4BB5;
            case "pink":
                return dark ? 0xFFEE8FC8 : 0xFFA8307F;
            default:
                return dark ? 0xFF4CC1AB : 0xFF0F6B5C;
        }
    }
}
