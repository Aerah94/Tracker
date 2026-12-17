import type {
  IsoDate,
  PayableFrequency,
  PayableInstanceOverride,
  PayableOccurrenceStatus,
  PayableRule,
  ResolvedPayableOccurrence,
} from '@/types/tracker';
import {
  addDays,
  addMonthsClamped,
  clampDayInMonth,
  compareDates,
  getPayWeekStart,
  parseDate,
} from '@/domain/date';

const MAX_OCCURRENCES_SAFETY_CAP = 5000;

export const FREQUENCY_LABELS: Record<PayableFrequency, string> = {
  'one-off': 'One-off',
  weekly: 'Weekly',
  'bi-weekly': 'Every 2 Weeks',
  'semi-monthly': 'Twice a Month',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

export function makeOccurrenceId(ruleId: string, occurrenceIndex: number): string {
  return `${ruleId}::${occurrenceIndex}`;
}

export function getMaxOccurrencesForRule(rule: PayableRule): number | null {
  if (rule.frequency === 'one-off') return 1;
  if (rule.totalInstallments != null && rule.totalInstallments > 0) {
    const offset = Math.max(0, rule.paidInstallmentsOffset ?? 0);
    return Math.max(0, rule.totalInstallments - offset);
  }
  return null;
}

export function getOccurrenceDueDate(
  rule: PayableRule,
  occurrenceIndex: number,
): IsoDate {
  if (occurrenceIndex < 0) {
    throw new Error('occurrenceIndex must be non-negative');
  }

  switch (rule.frequency) {
    case 'one-off':
      return rule.startDate;
    case 'weekly':
      return addDays(rule.startDate, occurrenceIndex * 7);
    case 'bi-weekly':
      return addDays(rule.startDate, occurrenceIndex * 14);
    case 'monthly':
      return addMonthsClamped(rule.startDate, occurrenceIndex);
    case 'quarterly':
      return addMonthsClamped(rule.startDate, occurrenceIndex * 3);
    case 'yearly':
      return addMonthsClamped(rule.startDate, occurrenceIndex * 12);
    case 'semi-monthly': {
      const start = parseDate(rule.startDate);
      const d1 = start.day;
      let d2 = rule.semiMonthlySecondDay ?? (d1 <= 15 ? 30 : 15);
      if (d2 === d1) {
        d2 = d1 <= 15 ? Math.min(30, d1 + 15) : Math.max(1, d1 - 15);
      }
      const lowDay = Math.min(d1, d2);
      const highDay = Math.max(d1, d2);
      const startSlot = start.day === lowDay ? 0 : 1;

      const totalSlots = startSlot + occurrenceIndex;
      const monthOffset = Math.floor(totalSlots / 2);
      const slotInMonth = totalSlots % 2;

      const ym = Temporal.PlainYearMonth.from({
        year: start.year,
        month: start.month,
      }).add({ months: monthOffset });

      const targetDay = slotInMonth === 0 ? lowDay : highDay;
      return clampDayInMonth(ym.year, ym.month, targetDay);
    }
  }
}

export function resolveOccurrenceStatus(params: {
  dueDate: IsoDate;
  today: IsoDate;
  remainingCents: number;
  paidTotalCents: number;
  skipped: boolean;
}): PayableOccurrenceStatus {
  if (params.skipped) return 'skipped';
  if (params.remainingCents <= 0) return 'paid';
  if (compareDates(params.dueDate, params.today) < 0) return 'overdue';
  if (params.paidTotalCents > 0) return 'partial';
  if (compareDates(params.dueDate, params.today) === 0) return 'due_today';
  return 'upcoming';
}

export function buildResolvedOccurrence(params: {
  rule: PayableRule;
  occurrenceIndex: number;
  dueDate: IsoDate;
  override?: PayableInstanceOverride;
  today: IsoDate;
  paydayWeekday: number;
}): ResolvedPayableOccurrence {
  const { rule, occurrenceIndex, dueDate, override, today, paydayWeekday } = params;
  const effectiveAmountCents =
    override?.overrideAmountCents !== undefined
      ? override.overrideAmountCents
      : rule.defaultAmountCents;

  const payments = override?.payments ?? [];
  const paidTotalCents = payments.reduce((sum, p) => sum + p.amountCents, 0);
  const skipped = Boolean(override?.skipped);
  const remainingCents = skipped
    ? 0
    : Math.max(0, effectiveAmountCents - paidTotalCents);

  const offset = Math.max(0, rule.paidInstallmentsOffset ?? 0);
  const installmentNumber =
    rule.totalInstallments && rule.totalInstallments > 0
      ? offset + occurrenceIndex + 1
      : undefined;

  return {
    occurrenceId: makeOccurrenceId(rule.id, occurrenceIndex),
    ruleId: rule.id,
    occurrenceIndex,
    title: rule.title,
    category: rule.category,
    frequency: rule.frequency,
    dueDate,
    dueWeekStart: getPayWeekStart(dueDate, paydayWeekday),
    defaultAmountCents: rule.defaultAmountCents,
    effectiveAmountCents,
    paidTotalCents,
    remainingCents,
    status: resolveOccurrenceStatus({
      dueDate,
      today,
      remainingCents,
      paidTotalCents,
      skipped,
    }),
    isVariableAmount: rule.isVariableAmount,
    isOverriddenAmount: override?.overrideAmountCents !== undefined,
    installmentNumber,
    totalInstallments: rule.totalInstallments,
    paymentMethod: rule.paymentMethod,
    autopay: rule.autopay,
    skipped,
    ruleStatus: rule.status,
    payments,
    notes: override?.notes ?? rule.notes,
  };
}

export function generateOccurrencesInRange(params: {
  rules: PayableRule[];
  overrides: Record<string, PayableInstanceOverride>;
  rangeStart: IsoDate;
  rangeEnd: IsoDate;
  today: IsoDate;
  paydayWeekday: number;
}): ResolvedPayableOccurrence[] {
  const { rules, overrides, rangeStart, rangeEnd, today, paydayWeekday } = params;
  const results: ResolvedPayableOccurrence[] = [];
  const seenIds = new Set<string>();

  for (const rule of rules) {
    const maxOccurrences = getMaxOccurrencesForRule(rule);

    if (rule.status === 'active') {
      let index = 0;
      while (index < MAX_OCCURRENCES_SAFETY_CAP) {
        if (maxOccurrences !== null && index >= maxOccurrences) break;
        const dueDate = getOccurrenceDueDate(rule, index);
        if (compareDates(dueDate, rangeEnd) > 0) break;

        const occId = makeOccurrenceId(rule.id, index);
        const override = overrides[occId];

        if (compareDates(dueDate, rangeStart) >= 0 || (override && override.payments.length > 0)) {
          results.push(
            buildResolvedOccurrence({
              rule,
              occurrenceIndex: index,
              dueDate,
              override,
              today,
              paydayWeekday,
            }),
          );
          seenIds.add(occId);
        }

        index += 1;
      }
    }

    // Preserve any existing overrides (e.g. from paused/completed rules) so history & cashflow never lose records
    for (const override of Object.values(overrides)) {
      if (override.ruleId !== rule.id || seenIds.has(override.id)) continue;
      if (compareDates(override.dueDate, rangeEnd) > 0) continue;
      if (compareDates(override.dueDate, rangeStart) < 0 && override.payments.length === 0) continue;

      results.push(
        buildResolvedOccurrence({
          rule,
          occurrenceIndex: override.occurrenceIndex,
          dueDate: override.dueDate,
          override,
          today,
          paydayWeekday,
        }),
      );
      seenIds.add(override.id);
    }
  }

  results.sort((a, b) => {
    const cmp = compareDates(a.dueDate, b.dueDate);
    if (cmp !== 0) return cmp;
    return a.title.localeCompare(b.title);
  });

  return results;
}

export function getNextUnpaidDueDateForRule(
  rule: PayableRule,
  overrides: Record<string, PayableInstanceOverride>,
  today: IsoDate,
  anchorDate?: IsoDate,
): { dueDate: IsoDate; occurrenceIndex: number; installmentNumber?: number } | null {
  if (rule.status !== 'active') return null;
  const maxOccurrences = getMaxOccurrencesForRule(rule);
  const floorDate = anchorDate ?? today;
  let index = 0;

  while (index < MAX_OCCURRENCES_SAFETY_CAP) {
    if (maxOccurrences !== null && index >= maxOccurrences) return null;
    const dueDate = getOccurrenceDueDate(rule, index);
    const occId = makeOccurrenceId(rule.id, index);
    const override = overrides[occId];

    if (override?.skipped) {
      index += 1;
      continue;
    }

    const effectiveAmount = override?.overrideAmountCents ?? rule.defaultAmountCents;
    const paid = (override?.payments ?? []).reduce((s, p) => s + p.amountCents, 0);

    if (
      paid < effectiveAmount &&
      (compareDates(dueDate, floorDate) >= 0 || paid > 0 || rule.frequency === 'one-off')
    ) {
      const offset = Math.max(0, rule.paidInstallmentsOffset ?? 0);
      return {
        dueDate,
        occurrenceIndex: index,
        installmentNumber:
          rule.totalInstallments && rule.totalInstallments > 0
            ? offset + index + 1
            : undefined,
      };
    }

    index += 1;
  }

  return null;
}

export function getRulePaidInstallmentsCount(
  rule: PayableRule,
  overrides: Record<string, PayableInstanceOverride>,
): number {
  const offset = Math.max(0, rule.paidInstallmentsOffset ?? 0);
  const maxTracked = getMaxOccurrencesForRule(rule);
  let newlyPaid = 0;

  for (const override of Object.values(overrides)) {
    if (override.ruleId !== rule.id || override.skipped) continue;
    if (maxTracked !== null && override.occurrenceIndex >= maxTracked) continue;
    const effective = override.overrideAmountCents ?? rule.defaultAmountCents;
    const paid = override.payments.reduce((s, p) => s + p.amountCents, 0);
    if (paid >= effective) {
      newlyPaid += 1;
    }
  }

  const total = offset + newlyPaid;
  if (rule.totalInstallments && rule.totalInstallments > 0) {
    return Math.min(rule.totalInstallments, total);
  }
  return total;
}

export function computeMonthlyEquivalentCents(rule: PayableRule): number {
  if (rule.status !== 'active') return 0;
  const amt = rule.defaultAmountCents;
  switch (rule.frequency) {
    case 'one-off':
      return 0;
    case 'weekly':
      return Math.round((amt * 52) / 12);
    case 'bi-weekly':
      return Math.round((amt * 26) / 12);
    case 'semi-monthly':
      return amt * 2;
    case 'monthly':
      return amt;
    case 'quarterly':
      return Math.round(amt / 3);
    case 'yearly':
      return Math.round(amt / 12);
  }
}
