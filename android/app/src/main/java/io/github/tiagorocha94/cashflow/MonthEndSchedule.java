package io.github.tiagorocha94.cashflow;

import java.util.Calendar;

final class MonthEndSchedule {

    private MonthEndSchedule() {}

    static long nextTriggerMillis(long nowMillis) {
        Calendar trigger = Calendar.getInstance();
        trigger.setTimeInMillis(nowMillis);
        trigger.set(Calendar.DAY_OF_MONTH, trigger.getActualMaximum(Calendar.DAY_OF_MONTH));
        trigger.set(Calendar.HOUR_OF_DAY, 12);
        trigger.set(Calendar.MINUTE, 0);
        trigger.set(Calendar.SECOND, 0);
        trigger.set(Calendar.MILLISECOND, 0);
        if (trigger.getTimeInMillis() <= nowMillis) {
            trigger.add(Calendar.MONTH, 1);
            trigger.set(Calendar.DAY_OF_MONTH, trigger.getActualMaximum(Calendar.DAY_OF_MONTH));
            trigger.set(Calendar.HOUR_OF_DAY, 12);
            trigger.set(Calendar.MINUTE, 0);
            trigger.set(Calendar.SECOND, 0);
            trigger.set(Calendar.MILLISECOND, 0);
        }
        return trigger.getTimeInMillis();
    }
}
