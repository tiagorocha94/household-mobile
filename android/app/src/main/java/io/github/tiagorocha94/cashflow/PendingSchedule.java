package io.github.tiagorocha94.cashflow;

import java.util.Calendar;

final class PendingSchedule {

    private static final int AUTOMATIC_NOTIFICATION_PREFIX = 0x20000000;

    private PendingSchedule() {}

    static long triggerMillis(String dueDate, long nowMillis) {
        Calendar trigger = dateAtNoon(dueDate);
        if (trigger == null) return -1;

        Calendar today = Calendar.getInstance();
        today.setTimeInMillis(nowMillis);
        today.set(Calendar.HOUR_OF_DAY, 0);
        today.set(Calendar.MINUTE, 0);
        today.set(Calendar.SECOND, 0);
        today.set(Calendar.MILLISECOND, 0);
        long triggerMillis = trigger.getTimeInMillis();
        return triggerMillis > nowMillis && triggerMillis >= today.getTimeInMillis()
            ? triggerMillis
            : -1;
    }

    static String nextFutureDate(
        String frequency,
        String startDate,
        String currentDate,
        String endDate,
        long nowMillis
    ) {
        String candidate = currentDate;
        while (candidate != null) {
            if (
                endDate != null
                    && endDate.length() > 0
                    && !"null".equals(endDate)
                    && candidate.compareTo(endDate) > 0
            ) return null;
            if (triggerMillis(candidate, nowMillis) > 0) return candidate;
            candidate = nextDate(frequency, startDate, candidate);
        }
        return null;
    }

    static String nextDate(String frequency, String startDate, String currentDate) {
        Calendar anchor = dateAtNoon(startDate);
        Calendar current = dateAtNoon(currentDate);
        if (anchor == null || current == null) return null;
        if (!"monthly".equals(frequency) && !"yearly".equals(frequency)) return null;

        int months = "monthly".equals(frequency) ? 1 : 12;
        int targetDay = anchor.get(Calendar.DAY_OF_MONTH);
        current.set(Calendar.DAY_OF_MONTH, 1);
        current.add(Calendar.MONTH, months);
        int lastDay = current.getActualMaximum(Calendar.DAY_OF_MONTH);
        current.set(Calendar.DAY_OF_MONTH, Math.min(targetDay, lastDay));
        return String.format(
            java.util.Locale.ROOT,
            "%04d-%02d-%02d",
            current.get(Calendar.YEAR),
            current.get(Calendar.MONTH) + 1,
            current.get(Calendar.DAY_OF_MONTH)
        );
    }

    static int automaticNotificationId(String date) {
        return AUTOMATIC_NOTIFICATION_PREFIX | Integer.parseInt(date.replace("-", ""));
    }

    private static Calendar dateAtNoon(String date) {
        if (date == null || !date.matches("\\d{4}-\\d{2}-\\d{2}")) return null;
        try {
            int year = Integer.parseInt(date.substring(0, 4));
            int month = Integer.parseInt(date.substring(5, 7));
            int day = Integer.parseInt(date.substring(8, 10));
            Calendar result = Calendar.getInstance();
            result.clear();
            result.setLenient(false);
            result.set(year, month - 1, day, 12, 0, 0);
            result.getTimeInMillis();
            return result;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }
}
