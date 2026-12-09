// The "Where did it go?" fields of the movement form, as typed text, and how they become a
// MovementDetail. Pure: the screen only shows the fields and the errors this returns. Everything is
// optional and may be partial; only what the server would refuse (more than the expense, a credit
// whose parts do not add up) stops the movement from being saved.
import type { Instrument } from './accounts.ts';
import { t } from './i18n/index.ts';
import { centsToInput } from './form.ts';
import { describeParseError, parseEuros } from './money.ts';
import type { DetailLine, MovementDetail } from './movement-detail.ts';

/** What was typed for one instrument. */
export interface LineFields {
  amount: string;
  value: string;
}

/** Everything typed in the section. Which of it counts depends on the category's kind of detail. */
export interface DetailFields {
  /** The savings, goal or investment account, the credit or the policy, picked; null when none is. */
  accountId: number | null;
  /** Savings: the account's value now. */
  value: string;
  /** Investments: what each instrument got, by instrument id. */
  lines: Record<number, LineFields>;
  /**
   * Investments with one instrument: its amount is the expense's amount, and follows it until the
   * person types another.
   */
  follow: boolean;
  /** Credits. */
  principal: string;
  interest: string;
  extraordinary: boolean;
}

export function emptyDetailFields(): DetailFields {
  return {
    accountId: null,
    value: '',
    lines: {},
    follow: false,
    principal: '',
    interest: '',
    extraordinary: false,
  };
}

/** The fields to start from when editing a movement that has a detail. */
export function fieldsFromDetail(detail: MovementDetail | null | undefined): DetailFields {
  const fields = emptyDetailFields();
  if (!detail) return fields;
  const money = (cents: number | null) => (cents === null ? '' : centsToInput(cents));
  if (detail.kind === 'savings') {
    return { ...fields, accountId: detail.accountId, value: money(detail.valueCents) };
  }
  if (detail.kind === 'goals') return { ...fields, accountId: detail.accountId };
  if (detail.kind === 'insurance') return { ...fields, accountId: detail.policyId };
  if (detail.kind === 'investments') {
    const lines: Record<number, LineFields> = {};
    for (const l of detail.lines) {
      lines[l.instrumentId] = { amount: money(l.amountCents), value: money(l.valueCents) };
    }
    return { ...fields, accountId: detail.accountId, lines };
  }
  return {
    ...fields,
    accountId: detail.creditId,
    principal: money(detail.principalCents),
    interest: money(detail.interestCents),
    extraordinary: detail.extraordinary,
  };
}

/** The message for each field that is not right; missing fields are fine. */
export interface DetailErrors {
  value?: string;
  lines?: Record<number, { amount?: string; value?: string }>;
  principal?: string;
  interest?: string;
  /** The split or the parts as a whole: more than the expense, or not adding up to it. */
  total?: string;
}

export type DetailResult =
  { ok: true; detail: MovementDetail | null } | { ok: false; errors: DetailErrors };

/** An amount that may also be zero (an interest-only payment has no principal). */
function parseAllowingZero(text: string) {
  return /^0+(?:[.,]0{1,2})?$/.test(text.trim())
    ? ({ ok: true, cents: 0 } as const)
    : parseEuros(text);
}

/** Cents, null for nothing typed, or the message when what was typed is not an amount. */
function optionalCents(text: string): { cents: number | null } | { error: string } {
  if (text.trim() === '') return { cents: null };
  const parsed = parseEuros(text);
  return parsed.ok ? { cents: parsed.cents } : { error: describeParseError(parsed.error) };
}

/** What the instruments of the account have been given so far, ignoring what is not an amount. */
export function assignedCents(fields: DetailFields, instruments: readonly Instrument[]): number {
  let total = 0;
  for (const instrument of instruments) {
    const parsed = parseEuros(fields.lines[instrument.id]?.amount ?? '');
    if (parsed.ok) total += parsed.cents;
  }
  return total;
}

export type DetailKind = MovementDetail['kind'];

/**
 * Turns the typed fields into the detail to keep with the movement. `amountCents` is the
 * expense's amount, or null while it is not a valid amount (the form then says so itself).
 * `instruments` are those of the picked investment account.
 */
export function buildDetail(
  kind: DetailKind,
  fields: DetailFields,
  amountCents: number | null,
  instruments: readonly Instrument[],
): DetailResult {
  if (fields.accountId === null) return { ok: true, detail: null };

  if (kind === 'savings') {
    const value = optionalCents(fields.value);
    if ('error' in value) return { ok: false, errors: { value: value.error } };
    return { ok: true, detail: { kind, accountId: fields.accountId, valueCents: value.cents } };
  }

  if (kind === 'goals') return { ok: true, detail: { kind, accountId: fields.accountId } };

  if (kind === 'insurance') return { ok: true, detail: { kind, policyId: fields.accountId } };

  if (kind === 'investments') {
    const errors: DetailErrors = {};
    const lines: DetailLine[] = [];
    for (const instrument of instruments) {
      const typed = fields.lines[instrument.id];
      if (!typed || typed.amount.trim() === '') continue;
      const amount = parseEuros(typed.amount);
      if (!amount.ok) {
        errors.lines = {
          ...errors.lines,
          [instrument.id]: { amount: describeParseError(amount.error) },
        };
        continue;
      }
      const value = optionalCents(typed.value);
      if ('error' in value) {
        errors.lines = { ...errors.lines, [instrument.id]: { value: value.error } };
        continue;
      }
      lines.push({
        instrumentId: instrument.id,
        amountCents: amount.cents,
        valueCents: value.cents,
      });
    }
    const total = lines.reduce((sum, l) => sum + l.amountCents, 0);
    if (amountCents !== null && total > amountCents) {
      errors.total = t('detail.tooMuch', { over: centsToInput(total - amountCents) });
    }
    if (errors.lines || errors.total) return { ok: false, errors };
    return { ok: true, detail: { kind, accountId: fields.accountId, lines } };
  }

  // A credit payment: the principal and the interest add up to the expense. Nothing typed keeps
  // no detail yet; the principal alone leaves the rest of the expense as the interest.
  const principalText = fields.principal.trim();
  const interestText = fields.interest.trim();
  if (principalText === '' && interestText === '') return { ok: true, detail: null };
  const errors: DetailErrors = {};
  const principal = principalText === '' ? null : parseAllowingZero(principalText);
  const interest = interestText === '' ? null : parseAllowingZero(interestText);
  if (principal && !principal.ok) errors.principal = describeParseError(principal.error);
  if (interest && !interest.ok) errors.interest = describeParseError(interest.error);
  if (errors.principal || errors.interest) return { ok: false, errors };
  if (amountCents === null) return { ok: true, detail: null };
  const principalCents = principal ? (principal as { cents: number }).cents : null;
  const interestCents = interest ? (interest as { cents: number }).cents : null;
  const p = principalCents ?? amountCents - (interestCents ?? 0);
  const i = interestCents ?? amountCents - p;
  if (p < 0 || i < 0 || p + i !== amountCents) {
    return {
      ok: false,
      errors: { total: t('detail.creditSum', { amount: centsToInput(amountCents) }) },
    };
  }
  return {
    ok: true,
    detail: {
      kind,
      creditId: fields.accountId,
      principalCents: p,
      interestCents: i,
      extraordinary: fields.extraordinary,
    },
  };
}
