import type { IsoDate, TrackerState } from '@/types/tracker';
import { addDays, getPayWeekStart, parseDate, todayIso } from '@/domain/date';
import { DEFAULT_PAYMENT_METHODS } from '@/domain/categories';

export function createSampleState(today: IsoDate = todayIso()): TrackerState {
  const w0 = getPayWeekStart(today, 1); // Current Mon–Sun week
  const wPrev = addDays(w0, -7); // Previous Monday (anchor)
  const w0Tue = addDays(w0, 1);
  const w0Wed = addDays(w0, 2);
  const w0Fri = addDays(w0, 4);
  const w0Sat = addDays(w0, 5);
  const wPrevFri = addDays(wPrev, 4);
  const w1Wed = addDays(w0, 9);
  const w2Wed = addDays(w0, 16);
  const w2Fri = addDays(w0, 18);

  // Pick next 15th or 30th on or after w0 for Condo Assoc Dues (semi-monthly)
  const w0Plain = parseDate(w0);
  const semiStart =
    w0Plain.day <= 15
      ? Temporal.PlainDate.from({ year: w0Plain.year, month: w0Plain.month, day: 15 }).toString()
      : Temporal.PlainDate.from(
          { year: w0Plain.year, month: w0Plain.month, day: 30 },
          { overflow: 'constrain' },
        ).toString();

  const nowIso = new Date().toISOString();

  return {
    schemaVersion: 1,
    settings: {
      schemaVersion: 1,
      startingBalanceCents: 420000, // ₱4,200 prior rollover entering last Monday
      balanceAnchorDate: wPrev,
      paydayWeekday: 1, // Monday -> Sunday
      sourceCurrency: 'AUD',
      defaultWeeklyForeignCents: 85000, // A$850.00 / week
      planningFxRate: 38.0, // ₱38.00 / AUD = ₱32,300 / week
      defaultFeePhpCents: 0,
      weeklySavingsTargetCents: 300000, // ₱3,000 / week optional goal
      savingsTargetEnabled: false,
      lookaheadWeeks: 8,
      paymentMethods: [...DEFAULT_PAYMENT_METHODS],
      onboardingCompleted: true,
    },
    incomes: [
      {
        id: 'sample-inc-prev',
        kind: 'salary',
        weekStart: wPrev,
        receivedOn: wPrev,
        title: 'Weekly Salary (AUD → PHP)',
        foreignAmountCents: 85000,
        foreignCurrency: 'AUD',
        fxRateUsed: 37.85,
        transferFeePhpCents: 0,
        netPhpCents: 3217250, // ₱32,172.50
        paymentMethod: 'BDO',
        notes: 'Wise transfer settled Monday morning',
        createdAt: nowIso,
      },
      {
        id: 'sample-inc-w0',
        kind: 'salary',
        weekStart: w0,
        receivedOn: w0,
        title: 'Weekly Salary (AUD → PHP)',
        foreignAmountCents: 85000,
        foreignCurrency: 'AUD',
        fxRateUsed: 38.12,
        transferFeePhpCents: 0,
        netPhpCents: 3240200, // ₱32,402.00
        paymentMethod: 'BDO',
        notes: 'Confirmed Monday deposit',
        createdAt: nowIso,
      },
    ],
    payableRules: [
      {
        id: 'sample-water',
        title: 'Maynilad / Manila Water',
        category: 'Utilities',
        defaultAmountCents: 68000, // ₱680
        isVariableAmount: true,
        frequency: 'monthly',
        startDate: wPrevFri, // Overdue from last week
        paymentMethod: 'GCash',
        status: 'active',
        notes: 'Check e-bill before confirming payment',
        createdAt: nowIso,
      },
      {
        id: 'sample-subs',
        title: 'Spotify + iCloud+',
        category: 'Subscriptions',
        defaultAmountCents: 39900, // ₱399
        isVariableAmount: false,
        frequency: 'monthly',
        startDate: w0Tue,
        paymentMethod: 'Credit Card',
        autopay: true,
        status: 'active',
        createdAt: nowIso,
      },
      {
        id: 'sample-internet',
        title: 'Converge Fiber 200Mbps',
        category: 'Internet & Mobile',
        defaultAmountCents: 169900, // ₱1,699
        isVariableAmount: false,
        frequency: 'monthly',
        startDate: w0Wed,
        paymentMethod: 'GCash',
        status: 'active',
        createdAt: nowIso,
      },
      {
        id: 'sample-meralco',
        title: 'Meralco Electricity',
        category: 'Utilities',
        defaultAmountCents: 450000, // ₱4,500 est
        isVariableAmount: true,
        frequency: 'monthly',
        startDate: w0Fri,
        paymentMethod: 'BDO',
        status: 'active',
        notes: 'Variable bill — update exact amount when statement arrives',
        createdAt: nowIso,
      },
      {
        id: 'sample-spaylater',
        title: 'Laptop Installment (SPayLater)',
        category: 'Loans & Installments',
        defaultAmountCents: 245000, // ₱2,450
        isVariableAmount: false,
        frequency: 'monthly',
        startDate: w0Sat,
        totalInstallments: 12,
        paidInstallmentsOffset: 3, // Starts at 4/12
        paymentMethod: 'GCash',
        status: 'active',
        createdAt: nowIso,
      },
      {
        id: 'sample-pagibig',
        title: 'Pag-IBIG MP2 Savings Bill',
        category: 'Insurance & Gov',
        defaultAmountCents: 200000, // ₱2,000
        isVariableAmount: false,
        frequency: 'monthly',
        startDate: w1Wed,
        paymentMethod: 'Maya',
        status: 'active',
        createdAt: nowIso,
      },
      {
        id: 'sample-condo',
        title: 'Condo Assoc. Dues',
        category: 'Housing',
        defaultAmountCents: 150000, // ₱1,500 twice a month
        isVariableAmount: false,
        frequency: 'semi-monthly',
        startDate: semiStart,
        semiMonthlySecondDay: parseDate(semiStart).day <= 15 ? 30 : 15,
        paymentMethod: 'BDO',
        status: 'active',
        createdAt: nowIso,
      },
      {
        id: 'sample-rent',
        title: 'Apartment Rent',
        category: 'Housing',
        defaultAmountCents: 2200000, // ₱22,000
        isVariableAmount: false,
        frequency: 'monthly',
        startDate: w2Wed,
        paymentMethod: 'BDO',
        status: 'active',
        notes: 'Heavy week — covered by prior week rollover',
        createdAt: nowIso,
      },
      {
        id: 'sample-bdo-card',
        title: 'BDO Credit Card Statement',
        category: 'Credit Cards',
        defaultAmountCents: 1850000, // ₱18,500 est
        isVariableAmount: true,
        frequency: 'monthly',
        startDate: w2Fri,
        paymentMethod: 'BDO',
        status: 'active',
        createdAt: nowIso,
      },
    ],
    payableOverrides: {
      'sample-subs::0': {
        id: 'sample-subs::0',
        ruleId: 'sample-subs',
        occurrenceIndex: 0,
        dueDate: w0Tue,
        payments: [
          {
            id: 'sample-pay-subs',
            amountCents: 39900,
            paidOn: w0Tue <= today ? w0Tue : w0,
            paymentMethod: 'Credit Card',
            notes: 'Charged automatically',
            createdAt: nowIso,
          },
        ],
      },
    },
    expenses: [
      {
        id: 'sample-exp-prev-1',
        title: 'Weekly Groceries (Landers)',
        category: 'Groceries',
        amountCents: 645000, // ₱6,450
        occurredOn: addDays(wPrev, 2),
        paymentMethod: 'BDO',
        createdAt: nowIso,
      },
      {
        id: 'sample-exp-prev-2',
        title: 'Grab & Fuel',
        category: 'Transportation',
        amountCents: 210000, // ₱2,100
        occurredOn: addDays(wPrev, 5),
        paymentMethod: 'GCash',
        createdAt: nowIso,
      },
      {
        id: 'sample-exp-w0-1',
        title: 'SM Supermarket Groceries',
        category: 'Groceries',
        amountCents: 345000, // ₱3,450
        occurredOn: w0,
        paymentMethod: 'BDO',
        createdAt: nowIso,
      },
      {
        id: 'sample-exp-w0-2',
        title: 'Lunch & Coffee',
        category: 'Food & Dining',
        amountCents: 68000, // ₱680
        occurredOn: w0Tue <= today ? w0Tue : w0,
        paymentMethod: 'Cash',
        createdAt: nowIso,
      },
    ],
  };
}
