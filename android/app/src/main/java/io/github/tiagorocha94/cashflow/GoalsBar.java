package io.github.tiagorocha94.cashflow;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;

/**
 * A progress bar drawn as a picture, so its colour can follow the accent the person chose on
 * every Android version (a RemoteViews progress bar cannot be tinted before Android 12).
 */
final class GoalsBar {

    private GoalsBar() {}

    /** A small bar for list rows: many of them travel to the launcher together, so keep it light. */
    static Bitmap drawSmall(int percent, int fillColor, int trackColor) {
        return draw(200, 12, percent, fillColor, trackColor);
    }

    /** A rounded track with `percent` (0–100) of it filled from the left. */
    private static Bitmap draw(int width, int height, int percent, int fillColor, int trackColor) {
        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        float radius = height / 2f;
        paint.setColor(trackColor);
        canvas.drawRoundRect(new RectF(0, 0, width, height), radius, radius, paint);
        int clamped = Math.max(0, Math.min(100, percent));
        if (clamped > 0) {
            float right = Math.max(height, width * clamped / 100f);
            paint.setColor(fillColor);
            canvas.drawRoundRect(new RectF(0, 0, right, height), radius, radius, paint);
        }
        return bitmap;
    }
}
