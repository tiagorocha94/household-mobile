// What the Goals widget shows, worked out from the last goals read. The phone's side only
// draws it: it never reads the server and never works anything out itself.
import { formatMonthShort, yearOf } from './date.ts';
import { localDay } from './widget-account.ts';
import { goalsTotals, groupGoals } from './goals.ts';
import type { GoalsSnapshot } from './goals-load.ts';
import { t } from './i18n/index.ts';
import { formatCents, formatWholeEuros } from './money.ts';

interface WidgetGoalRow {
  name: string;
  /** What is saved and the target, as text; both the hidden word when amounts are hidden. */
  saved: string;
  target: string;
  /** The real amounts, shown for a moment when the person taps the eye. */
  savedReal: string;
  targetReal: string;
  /** Whole percent for the bar, 0–100. */
  progressPct: number;
  /** When the goal ends: "Ends Jun 2027". */
  ends: string;
}

export interface WidgetGoals {
  /** False before anything was read, or when the phone is not connected. */
  hasData: boolean;
  title: string;
  /** The total saved in goals, or the hidden word. */
  saved: string;
  /** True while amounts are hidden: the widget then offers a tap to show `savedReal` and the rows' real amounts. */
  hidden: boolean;
  /** The total saved in goals, whether or not amounts are hidden. */
  savedReal: string;
  /** The active goals, the one that ends first leading. */
  rows: WidgetGoalRow[];
  /** What to say when there is nothing to show. */
  empty: string;
  /** The day the goals were read (YYYY-MM-DD on this phone); empty when nothing was read. */
  readDay: string;
  /** The wording of how old the read is, so it follows the app's language; `{days}` is replaced. */
  updatedToday: string;
  updatedYesterday: string;
  updatedDaysAgo: string;
  /** What to say once the read is a week old or more, instead of the age. */
  old: string;
}

const ageWords = () => ({
  updatedToday: t('widget.updatedToday'),
  updatedYesterday: t('widget.updatedYesterday'),
  updatedDaysAgo: t('widget.updatedDaysAgo'),
  old: t('widget.goalsOld'),
});

/** Formats the last read for the widget; "no data" when nothing has been read. */
export function buildWidgetGoals(
  snapshot: GoalsSnapshot | null,
  hide: boolean,
  month: string,
): WidgetGoals {
  const hidden = t('privacy.hiddenAmount');
  if (snapshot === null) {
    return {
      hasData: false,
      title: t('menu.goals'),
      saved: '',
      hidden: false,
      savedReal: '',
      rows: [],
      empty: t('widget.goalsEmpty'),
      readDay: '',
      ...ageWords(),
    };
  }
  const totals = goalsTotals(snapshot.accounts, month);
  const active = groupGoals(
    snapshot.accounts.flatMap((a) => a.goals),
    month,
  ).active;
  return {
    hasData: true,
    title: t('menu.goals'),
    saved: hide ? hidden : formatCents(totals.savedCents),
    hidden: hide,
    savedReal: formatCents(totals.savedCents),
    rows: active.map((g) => ({
      name: g.name,
      saved: hide ? hidden : formatCents(g.balanceCents),
      target: hide ? hidden : formatWholeEuros(g.targetCents),
      savedReal: formatCents(g.balanceCents),
      targetReal: formatWholeEuros(g.targetCents),
      progressPct: Math.max(0, Math.min(100, g.progressPct)),
      ends: t('widget.goalEnds', {
        month: `${formatMonthShort(g.endMonth)} ${yearOf(g.endMonth)}`,
      }),
    })),
    empty: totals.goalCount === 0 ? t('goals.none') : t('widget.goalsEmpty'),
    readDay: localDay(snapshot.readAt),
    ...ageWords(),
  };
}
