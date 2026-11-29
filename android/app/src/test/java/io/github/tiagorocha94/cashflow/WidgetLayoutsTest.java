package io.github.tiagorocha94.cashflow;

import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.Test;

public class WidgetLayoutsTest {

    /** The only views Android lets a widget (RemoteViews) inflate; any other makes it fail to load. */
    private static final Set<String> ALLOWED = new HashSet<>(Arrays.asList(
        "AdapterViewFlipper", "FrameLayout", "GridLayout", "GridView", "ImageButton", "ImageView",
        "LinearLayout", "ListView", "ProgressBar", "RelativeLayout", "StackView", "TextClock",
        "TextView", "include", "ViewFlipper", "Button", "Chronometer", "AnalogClock"
    ));

    @Test
    public void everyWidgetLayoutUsesOnlyViewsAWidgetMayInflate() throws Exception {
        File[] layouts = new File("src/main/res/layout").listFiles((dir, name) -> name.startsWith("widget_"));
        assertTrue("no widget layouts found", layouts != null && layouts.length > 0);
        Pattern tag = Pattern.compile("<([A-Za-z][\\w.]*)");
        for (File layout : layouts) {
            String xml = new String(Files.readAllBytes(layout.toPath()), StandardCharsets.UTF_8);
            Matcher found = tag.matcher(xml);
            while (found.find()) {
                assertTrue(
                    layout.getName() + " uses <" + found.group(1) + ">, which a widget cannot inflate",
                    ALLOWED.contains(found.group(1))
                );
            }
        }
    }
}
