import { describe, expect, it } from 'vitest';
import type { TrackerState } from '@/types/tracker';
import { computeCashflowForecast } from '@/domain/cashflow';

function makeBaseState(): TrackerState {
  return {
    schemaVersion: 1,
    settings: {
      schemaVersion: 1,
      startingBalanceCents: 1000000, // ₱10,000.00
      balanceAnchorDate: '2026-12-14', // Monday W0
      paydayWeekday: 1, // Mon–Sun
      sourceCurrency: 'AUD',
      defaultWeeklyForeignCents: 50000, // A$500
      planningFxRate: 40, // ₱20,000/week
      defaultFeePhpCents: 0,
      weeklySavingsTargetCents: 0,
      savingsTargetEnabled: false,
      lookaheadWeeks: 8,
      paymentMethods: ['BDO', 'GCash', 'Cash'],
      onboardingCompleted: true,
    },
    incomes: [],
    payableRules: [],
    payableOverrides: {},
    expenses: [],
  };
}

describe('cashflow forecast & Smart Safe-to-Spend', () => {
  it('propagates rollover across 8 weeks and protects cash needed for an upcoming heavy week', () => {
    const state = makeBaseState();
    // Week 0 (Dec 14–20): open ₱10k + ₱20k proj pay = ₱30k ending
    // Week 2 (Dec 28–Jan 3): heavy rent bill of ₱45,000 due Jan 1 (Friday W2)
    // Cumulative before W2 bills: ₱10k + ₱20k (W0) + ₱20k (W1) + ₱20k (W2) - ₱45k = ₱25,000
    // Wait: make heavy bill ₱65,000 in W2 so W0 ending is ₱30k, W1 ending is ₱50k, W2 ending is ₱5,000!
    state.payableRules.push({
      id: 'heavy-rent',
      title: 'Quarterly Lease',
      category: 'Housing',
      defaultAmountCents: 6500000, // ₱65,000
      isVariableAmount: false,
      frequency: 'one-off',
      startDate: '2027-01-01', // Friday of W2 (Dec 28–Jan 3)
      status: 'active',
      createdAt: '2026-12-14T00:00:00Z',
    });

    const forecast = computeCashflowForecast(state, '2026-12-16');

    expect(forecast.weeks[0].projectedClosingCents).toBe(3000000); // ₱30,000
    expect(forecast.weeks[1].projectedClosingCents).toBe(5000000); // ₱50,000
    expect(forecast.weeks[2].projectedClosingCents).toBe(500000);  // ₱5,000 (tightest!)
    expect(forecast.tightestWeek.weekIndex).toBe(2);
    expect(forecast.safeToSpendCents).toBe(500000); // Protected down to ₱5,000!
    expect(forecast.reservedForUpcomingCents).toBe(2500000); // ₱25,000 reserved for W2
    expect(forecast.shortfallCents).toBe(0);
  });

  it('never double-counts when paying a future bill early or recording partial payments across weeks', () => {
    const state = makeBaseState();
    state.payableRules.push({
      id: 'future-bill',
      title: 'Advance Bill',
      category: 'Utilities',
      defaultAmountCents: 800000, // ₱8,000
      isVariableAmount: false,
      frequency: 'one-off',
      startDate: '2026-12-30', // W2
      status: 'active',
      createdAt: '2026-12-14T00:00:00Z',
    });

    const baseline = computeCashflowForecast(state, '2026-12-16');
    const baselineW2Close = baseline.weeks[2].projectedClosingCents;

    // Pay ₱3,000 in W0 (Dec 16) and ₱5,000 early in W1 (Dec 22)
    state.payableOverrides['future-bill::0'] = {
      id: 'future-bill::0',
      ruleId: 'future-bill',
      occurrenceIndex: 0,
      dueDate: '2026-12-30',
      payments: [
        { id: 'p1', amountCents: 300000, paidOn: '2026-12-16', createdAt: '' },
        { id: 'p2', amountCents: 500000, paidOn: '2026-12-22', createdAt: '' },
      ],
    };

    const afterEarlyPayments = computeCashflowForecast(state, '2026-12-16');

    expect(afterEarlyPayments.actualCashOnHandCents).toBe(700000); // ₱10k - ₱3k paid today
    expect(afterEarlyPayments.weeks[0].paidPayablesCents).toBe(300000);
    expect(afterEarlyPayments.weeks[1].paidPayablesCents).toBe(500000);
    expect(afterEarlyPayments.weeks[2].dueUnpaidCents).toBe(0); // Fully covered!
    // Ending balance at W2 MUST match baseline identically (no double counting!)
    expect(afterEarlyPayments.weeks[2].projectedClosingCents).toBe(baselineW2Close);
  });

  it('includes overdue unpaid bills in W0 and flags shortfalls accurately', () => {
    const state = makeBaseState();
    // Anchor Dec 07, current week Dec 14, bill due Dec 10 (overdue!)
    state.settings.balanceAnchorDate = '2026-12-07';
    state.settings.startingBalanceCents = 500000; // ₱5,000
    state.settings.defaultWeeklyForeignCents = 25000; // ₱10,000/wk
    state.payableRules.push({
      id: 'late-card',
      title: 'Credit Card',
      category: 'Credit Cards',
      defaultAmountCents: 2000000, // ₱20,000 due Dec 10
      isVariableAmount: true,
      frequency: 'one-off',
      startDate: '2026-12-10',
      status: 'active',
      createdAt: '2026-12-07T00:00:00Z',
    });

    const forecast = computeCashflowForecast(state, '2026-12-16');

    expect(forecast.overdueCount).toBe(1);
    expect(forecast.overdueTotalCents).toBe(2000000);
    // W0: ₱5k + ₱10k - ₱20k = -₱5,000
    expect(forecast.weeks[0].projectedClosingCents).toBe(-500000);
    expect(forecast.safeToSpendCents).toBe(0);
    expect(forecast.shortfallCents).toBe(500000);
  });

  it('prevents double-counting salary when mid-week anchor already includes Monday paycheck', () => {
    const state = makeBaseState();
    state.settings.balanceAnchorDate = '2026-12-16'; // Wednesday
    state.settings.startingBalanceCents = 2500000; // ₱25k cash in bank today
    state.incomes.push({
      id: 'sal-w0',
      kind: 'salary',
      weekStart: '2026-12-14',
      receivedOn: '2026-12-14', // Monday (< anchor)
      title: 'Weekly Salary',
      foreignAmountCents: 50000,
      foreignCurrency: 'AUD',
      fxRateUsed: 40,
      netPhpCents: 2000000,
      createdAt: '2026-12-16T00:00:00Z',
    });
    state.expenses.push({
      id: 'exp-1',
      title: 'Lunch',
      category: 'Food & Dining',
      amountCents: 35000, // ₱350 spent on anchor day
      occurredOn: '2026-12-16',
      createdAt: '2026-12-16T00:00:00Z',
    });

    const forecast = computeCashflowForecast(state, '2026-12-16');
    expect(forecast.weeks[0].hasLoggedSalary).toBe(true);
    expect(forecast.weeks[0].projectedSalaryCents).toBe(0);
    expect(forecast.weeks[0].confirmedIncomeCents).toBe(0); // already inside startingBalanceCents
    expect(forecast.actualCashOnHandCents).toBe(2465000); // ₱25,000 - ₱350
    expect(forecast.weeks[0].projectedClosingCents).toBe(2465000);
  });
});
