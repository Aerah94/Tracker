import type {
  CashflowForecast,
  DailyExpense,
  IncomeEntry,
  IsoDate,
  PayablePayment,
  ResolvedPayableOccurrence,
  TrackerState,
  WeekCashflowSummary,
} from '@/types/tracker';
import {
  addDays,
  compareDates,
  formatWeekRange,
  getPayWeekEnd,
  getPayWeekStart,
  isDateInRange,
} from '@/domain/date';
import { convertForeignToPhpCents } from '@/domain/money';
import { generateOccurrencesInRange } from '@/domain/recurrence';

interface FlattenedPayment {
  payment: PayablePayment;
  occurrenceId: string;
}

function collectAllPayments(state: TrackerState): FlattenedPayment[] {
  const list: FlattenedPayment[] = [];
  for (const override of Object.values(state.payableOverrides)) {
    for (const payment of override.payments) {
      list.push({ payment, occurrenceId: override.id });
    }
  }
  return list;
}

function computeOpeningBalanceAtWeek(params: {
  state: TrackerState;
  allPayments: FlattenedPayment[];
  targetWeekStart: IsoDate;
}): number {
  const { state, allPayments, targetWeekStart } = params;
  const anchor = state.settings.balanceAnchorDate;

  let balance = state.settings.startingBalanceCents;

  for (const inc of state.incomes) {
    if (
      compareDates(inc.receivedOn, anchor) >= 0 &&
      compareDates(inc.receivedOn, targetWeekStart) < 0
    ) {
      balance += inc.netPhpCents;
    }
  }

  for (const { payment } of allPayments) {
    if (
      compareDates(payment.paidOn, anchor) >= 0 &&
      compareDates(payment.paidOn, targetWeekStart) < 0
    ) {
      balance -= payment.amountCents;
    }
  }

  for (const exp of state.expenses) {
    if (
      compareDates(exp.occurredOn, anchor) >= 0 &&
      compareDates(exp.occurredOn, targetWeekStart) < 0
    ) {
      balance -= exp.amountCents;
    }
  }

  return balance;
}

export function computeActualCashOnHandCents(
  state: TrackerState,
  today: IsoDate,
): number {
  const anchor = state.settings.balanceAnchorDate;
  const allPayments = collectAllPayments(state);

  let cash = state.settings.startingBalanceCents;
  for (const inc of state.incomes) {
    if (
      compareDates(inc.receivedOn, anchor) >= 0 &&
      compareDates(inc.receivedOn, today) <= 0
    ) {
      cash += inc.netPhpCents;
    }
  }
  for (const { payment } of allPayments) {
    if (
      compareDates(payment.paidOn, anchor) >= 0 &&
      compareDates(payment.paidOn, today) <= 0
    ) {
      cash -= payment.amountCents;
    }
  }
  for (const exp of state.expenses) {
    if (
      compareDates(exp.occurredOn, anchor) >= 0 &&
      compareDates(exp.occurredOn, today) <= 0
    ) {
      cash -= exp.amountCents;
    }
  }
  return cash;
}

function buildWeekSummary(params: {
  state: TrackerState;
  weekIndex: number;
  weekStart: IsoDate;
  currentWeekStart: IsoDate;
  openingBalanceCents: number;
  occurrences: ResolvedPayableOccurrence[];
  allPayments: FlattenedPayment[];
}): WeekCashflowSummary {
  const {
    state,
    weekIndex,
    weekStart,
    currentWeekStart,
    openingBalanceCents,
    occurrences,
    allPayments,
  } = params;
  const { settings } = state;
  const weekEnd = getPayWeekEnd(weekStart);

  const weekIncomes: IncomeEntry[] = state.incomes.filter((inc) =>
    isDateInRange(inc.receivedOn, weekStart, weekEnd),
  );
  const salaryEntries = state.incomes.filter(
    (i) => i.kind === 'salary' && (i.weekStart === weekStart || isDateInRange(i.receivedOn, weekStart, weekEnd)),
  );
  const extraIncomeEntries = weekIncomes.filter((i) => i.kind === 'extra');

  const hasLoggedSalary = state.incomes.some(
    (inc) => inc.kind === 'salary' && inc.weekStart === weekStart,
  );

  // Only cash movements on or after balanceAnchorDate alter the tracked cash pool
  const anchor = settings.balanceAnchorDate;
  const confirmedIncomeCents = weekIncomes
    .filter((i) => compareDates(i.receivedOn, anchor) >= 0)
    .reduce((s, i) => s + i.netPhpCents, 0);
  const isCurrentOrFuture = compareDates(weekStart, currentWeekStart) >= 0;
  const projectedSalaryCents =
    isCurrentOrFuture && !hasLoggedSalary
      ? convertForeignToPhpCents(
          settings.defaultWeeklyForeignCents,
          settings.planningFxRate,
          settings.defaultFeePhpCents,
        )
      : 0;
  const totalIncomeCents = confirmedIncomeCents + projectedSalaryCents;

  // Actual bill cash paid during [weekStart, weekEnd] on or after balanceAnchorDate
  const paidPayablesCents = allPayments.reduce((sum, { payment }) => {
    if (
      compareDates(payment.paidOn, anchor) >= 0 &&
      isDateInRange(payment.paidOn, weekStart, weekEnd)
    ) {
      return sum + payment.amountCents;
    }
    return sum;
  }, 0);

  // Overdue items: non-skipped unpaid bills due >= anchorDate and < currentWeekStart (only placed in W0)
  const overduePayables =
    weekIndex === 0
      ? occurrences.filter(
          (occ) =>
            !occ.skipped &&
            occ.remainingCents > 0 &&
            compareDates(occ.dueDate, anchor) >= 0 &&
            compareDates(occ.dueDate, currentWeekStart) < 0,
        )
      : [];

  const duePayables = occurrences.filter((occ) =>
    isDateInRange(occ.dueDate, weekStart, weekEnd),
  );

  const overdueUnpaidCents = overduePayables.reduce(
    (sum, occ) => sum + occ.remainingCents,
    0,
  );
  const dueUnpaidCents = duePayables.reduce(
    (sum, occ) => sum + (occ.skipped ? 0 : occ.remainingCents),
    0,
  );

  const totalPayablesDueCents =
    overdueUnpaidCents +
    duePayables.reduce(
      (sum, occ) => sum + (occ.skipped ? 0 : occ.effectiveAmountCents),
      0,
    );

  // Total cash covered/required in this week for progress display
  const duePaidThisCycleCents = duePayables.reduce(
    (sum, occ) => sum + (occ.skipped ? 0 : Math.min(occ.effectiveAmountCents, occ.paidTotalCents)),
    0,
  );
  const totalPayablesCoveredInWeekCents = duePaidThisCycleCents;

  const weekExpenses: DailyExpense[] = state.expenses
    .filter((exp) => isDateInRange(exp.occurredOn, weekStart, weekEnd))
    .sort((a, b) => compareDates(b.occurredOn, a.occurredOn));

  const dailyExpensesCents = weekExpenses
    .filter((e) => compareDates(e.occurredOn, anchor) >= 0)
    .reduce((s, e) => s + e.amountCents, 0);

  const savingsTargetCents =
    isCurrentOrFuture && settings.savingsTargetEnabled
      ? Math.max(0, settings.weeklySavingsTargetCents)
      : 0;

  const projectedClosingCents =
    openingBalanceCents +
    totalIncomeCents -
    paidPayablesCents -
    overdueUnpaidCents -
    dueUnpaidCents -
    dailyExpensesCents -
    savingsTargetCents;

  const isHeavyWeek =
    totalPayablesDueCents > 0 &&
    totalIncomeCents > 0 &&
    totalPayablesDueCents >= Math.round(totalIncomeCents * 0.6);

  return {
    weekIndex,
    weekStart,
    weekEnd,
    weekLabel: formatWeekRange(weekStart),
    openingBalanceCents,
    confirmedIncomeCents,
    projectedSalaryCents,
    totalIncomeCents,
    hasLoggedSalary,
    salaryEntries,
    extraIncomeEntries,
    paidPayablesCents,
    overdueUnpaidCents,
    dueUnpaidCents,
    totalPayablesDueCents,
    totalPayablesCoveredInWeekCents,
    dailyExpensesCents,
    savingsTargetCents,
    projectedClosingCents,
    overduePayables,
    duePayables,
    expenses: weekExpenses,
    isHeavyWeek,
    hasShortfall: projectedClosingCents < 0,
  };
}

export function computeCashflowForecast(
  state: TrackerState,
  today: IsoDate,
): CashflowForecast {
  const { settings } = state;
  const lookaheadWeeks = Math.max(4, Math.min(12, settings.lookaheadWeeks || 8));
  const currentWeekStart = getPayWeekStart(today, settings.paydayWeekday);
  const forecastEnd = addDays(currentWeekStart, lookaheadWeeks * 7 - 1);

  const allPayments = collectAllPayments(state);
  const rangeStart =
    compareDates(settings.balanceAnchorDate, currentWeekStart) <= 0
      ? settings.balanceAnchorDate
      : currentWeekStart;

  const occurrences = generateOccurrencesInRange({
    rules: state.payableRules,
    overrides: state.payableOverrides,
    rangeStart,
    rangeEnd: forecastEnd,
    today,
    paydayWeekday: settings.paydayWeekday,
  });

  const weeks: WeekCashflowSummary[] = [];
  let runningOpening = computeOpeningBalanceAtWeek({
    state,
    allPayments,
    targetWeekStart: currentWeekStart,
  });

  for (let i = 0; i < lookaheadWeeks; i++) {
    const weekStart = addDays(currentWeekStart, i * 7);
    const summary = buildWeekSummary({
      state,
      weekIndex: i,
      weekStart,
      currentWeekStart,
      openingBalanceCents: runningOpening,
      occurrences,
      allPayments,
    });
    weeks.push(summary);
    runningOpening = summary.projectedClosingCents;
  }

  const thisWeek = weeks[0];
  let tightestWeek = weeks[0];
  for (const wk of weeks) {
    if (wk.projectedClosingCents < tightestWeek.projectedClosingCents) {
      tightestWeek = wk;
    }
  }

  const safeToSpendCents = Math.max(0, tightestWeek.projectedClosingCents);
  const reservedForUpcomingCents = Math.max(
    0,
    thisWeek.projectedClosingCents - tightestWeek.projectedClosingCents,
  );
  const shortfallCents =
    tightestWeek.projectedClosingCents < 0
      ? Math.abs(tightestWeek.projectedClosingCents)
      : 0;

  const topTightestBills = [...tightestWeek.duePayables]
    .filter((o) => !o.skipped && o.remainingCents > 0)
    .sort((a, b) => b.remainingCents - a.remainingCents)
    .slice(0, 3);

  return {
    today,
    currentWeekStart,
    actualCashOnHandCents: computeActualCashOnHandCents(state, today),
    thisWeekProjectedEndingCents: thisWeek.projectedClosingCents,
    safeToSpendCents,
    reservedForUpcomingCents,
    shortfallCents,
    tightestWeek,
    weeks,
    overdueCount: thisWeek.overduePayables.length,
    overdueTotalCents: thisWeek.overdueUnpaidCents,
    topTightestBills,
  };
}

/**
 * Computes a single week summary for arbitrary weeks outside the lookahead strip
 * (e.g., inspecting a past week or week +10 via Prev/Next arrows or Calendar jump).
 */
export function computeSingleWeekDetail(
  state: TrackerState,
  targetWeekStart: IsoDate,
  today: IsoDate,
): WeekCashflowSummary {
  const forecast = computeCashflowForecast(state, today);
  const inStrip = forecast.weeks.find((w) => w.weekStart === targetWeekStart);
  if (inStrip) return inStrip;

  const { settings } = state;
  const currentWeekStart = forecast.currentWeekStart;
  const allPayments = collectAllPayments(state);
  const targetWeekEnd = getPayWeekEnd(targetWeekStart);

  // If future week beyond the strip, walk forward from the end of forecast.weeks
  if (compareDates(targetWeekStart, currentWeekStart) > 0) {
    const lastForecastWeek = forecast.weeks[forecast.weeks.length - 1];
    const occRangeStart =
      compareDates(settings.balanceAnchorDate, currentWeekStart) <= 0
        ? settings.balanceAnchorDate
        : currentWeekStart;
    const occurrences = generateOccurrencesInRange({
      rules: state.payableRules,
      overrides: state.payableOverrides,
      rangeStart: occRangeStart,
      rangeEnd: targetWeekEnd,
      today,
      paydayWeekday: settings.paydayWeekday,
    });

    let cursorOpening = lastForecastWeek.projectedClosingCents;
    let weekIdx = lastForecastWeek.weekIndex + 1;
    let cursorStart = addDays(lastForecastWeek.weekStart, 7);

    while (compareDates(cursorStart, targetWeekStart) <= 0) {
      const summary = buildWeekSummary({
        state,
        weekIndex: weekIdx,
        weekStart: cursorStart,
        currentWeekStart,
        openingBalanceCents: cursorOpening,
        occurrences,
        allPayments,
      });
      if (cursorStart === targetWeekStart) return summary;
      cursorOpening = summary.projectedClosingCents;
      cursorStart = addDays(cursorStart, 7);
      weekIdx += 1;
    }
  }

  // Past week before currentWeekStart
  const occRangeStart =
    compareDates(settings.balanceAnchorDate, targetWeekStart) <= 0
      ? settings.balanceAnchorDate
      : targetWeekStart;
  const occurrences = generateOccurrencesInRange({
    rules: state.payableRules,
    overrides: state.payableOverrides,
    rangeStart: occRangeStart,
    rangeEnd: targetWeekEnd,
    today,
    paydayWeekday: settings.paydayWeekday,
  });

  const opening = computeOpeningBalanceAtWeek({
    state,
    allPayments,
    targetWeekStart,
  });

  const diffWeeks = Math.round(
    (Temporal.PlainDate.from(currentWeekStart).until(
      Temporal.PlainDate.from(targetWeekStart),
      { largestUnit: 'days' },
    ).days) / 7,
  );

  return buildWeekSummary({
    state,
    weekIndex: diffWeeks,
    weekStart: targetWeekStart,
    currentWeekStart,
    openingBalanceCents: opening,
    occurrences,
    allPayments,
  });
}
