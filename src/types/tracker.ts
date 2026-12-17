export type IsoDate = string; // 'YYYY-MM-DD'

export type ForeignCurrency = 'AUD' | 'USD' | 'GBP' | 'EUR' | 'SGD';

export type ExpenseCategory =
  | 'Housing'
  | 'Utilities'
  | 'Groceries'
  | 'Food & Dining'
  | 'Transportation'
  | 'Internet & Mobile'
  | 'Credit Cards'
  | 'Loans & Installments'
  | 'Subscriptions'
  | 'Healthcare'
  | 'Insurance & Gov'
  | 'Family & Remittance'
  | 'Personal & Shopping'
  | 'Other';

export type PayableFrequency =
  | 'one-off'
  | 'weekly'
  | 'bi-weekly'
  | 'semi-monthly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

export type PayableRuleStatus = 'active' | 'paused' | 'completed';

export type PayableOccurrenceStatus =
  | 'paid'
  | 'partial'
  | 'overdue'
  | 'due_today'
  | 'upcoming'
  | 'skipped';

export interface TrackerSettings {
  schemaVersion: 1;
  startingBalanceCents: number;
  balanceAnchorDate: IsoDate;
  paydayWeekday: number; // 1 = Monday .. 7 = Sunday
  sourceCurrency: ForeignCurrency;
  defaultWeeklyForeignCents: number;
  planningFxRate: number; // e.g. 38.00 PHP per 1 foreign unit
  defaultFeePhpCents: number;
  weeklySavingsTargetCents: number;
  savingsTargetEnabled: boolean;
  lookaheadWeeks: number; // default 8 (4..12)
  paymentMethods: string[];
  onboardingCompleted: boolean;
}

export interface IncomeEntry {
  id: string;
  kind: 'salary' | 'extra';
  weekStart: IsoDate;
  receivedOn: IsoDate;
  title: string;
  foreignAmountCents?: number;
  foreignCurrency?: ForeignCurrency;
  fxRateUsed?: number;
  transferFeePhpCents?: number;
  netPhpCents: number;
  paymentMethod?: string;
  notes?: string;
  createdAt: string;
}

export interface PayableRule {
  id: string;
  title: string;
  category: ExpenseCategory;
  defaultAmountCents: number;
  isVariableAmount: boolean;
  frequency: PayableFrequency;
  startDate: IsoDate;
  semiMonthlySecondDay?: number;
  totalInstallments?: number;
  paidInstallmentsOffset?: number;
  paymentMethod?: string;
  autopay?: boolean;
  status: PayableRuleStatus;
  notes?: string;
  createdAt: string;
}

export interface PayablePayment {
  id: string;
  amountCents: number;
  paidOn: IsoDate;
  paymentMethod?: string;
  notes?: string;
  createdAt: string;
}

export interface PayableInstanceOverride {
  id: string; // `${ruleId}::${occurrenceIndex}`
  ruleId: string;
  occurrenceIndex: number;
  dueDate: IsoDate;
  overrideAmountCents?: number;
  payments: PayablePayment[];
  skipped?: boolean;
  notes?: string;
}

export interface DailyExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amountCents: number;
  occurredOn: IsoDate;
  paymentMethod?: string;
  notes?: string;
  createdAt: string;
}

export interface ResolvedPayableOccurrence {
  occurrenceId: string; // `${ruleId}::${occurrenceIndex}`
  ruleId: string;
  occurrenceIndex: number;
  title: string;
  category: ExpenseCategory;
  frequency: PayableFrequency;
  dueDate: IsoDate;
  dueWeekStart: IsoDate;
  defaultAmountCents: number;
  effectiveAmountCents: number;
  paidTotalCents: number;
  remainingCents: number;
  status: PayableOccurrenceStatus;
  isVariableAmount: boolean;
  isOverriddenAmount: boolean;
  installmentNumber?: number;
  totalInstallments?: number;
  paymentMethod?: string;
  autopay?: boolean;
  skipped: boolean;
  ruleStatus: PayableRuleStatus;
  payments: PayablePayment[];
  notes?: string;
}

export interface WeekCashflowSummary {
  weekIndex: number; // 0 = current week, >0 future, <0 past
  weekStart: IsoDate;
  weekEnd: IsoDate;
  weekLabel: string;
  openingBalanceCents: number;
  confirmedIncomeCents: number;
  projectedSalaryCents: number;
  totalIncomeCents: number;
  hasLoggedSalary: boolean;
  salaryEntries: IncomeEntry[];
  extraIncomeEntries: IncomeEntry[];
  paidPayablesCents: number;
  overdueUnpaidCents: number;
  dueUnpaidCents: number;
  totalPayablesDueCents: number;
  totalPayablesCoveredInWeekCents: number;
  dailyExpensesCents: number;
  savingsTargetCents: number;
  projectedClosingCents: number;
  overduePayables: ResolvedPayableOccurrence[];
  duePayables: ResolvedPayableOccurrence[];
  expenses: DailyExpense[];
  isHeavyWeek: boolean;
  hasShortfall: boolean;
}

export interface CashflowForecast {
  today: IsoDate;
  currentWeekStart: IsoDate;
  actualCashOnHandCents: number;
  thisWeekProjectedEndingCents: number;
  safeToSpendCents: number;
  reservedForUpcomingCents: number;
  shortfallCents: number;
  tightestWeek: WeekCashflowSummary;
  weeks: WeekCashflowSummary[];
  overdueCount: number;
  overdueTotalCents: number;
  topTightestBills: ResolvedPayableOccurrence[];
}

export interface TrackerState {
  schemaVersion: 1;
  settings: TrackerSettings;
  incomes: IncomeEntry[];
  payableRules: PayableRule[];
  payableOverrides: Record<string, PayableInstanceOverride>;
  expenses: DailyExpense[];
}

export type AppTab = 'week' | 'payables' | 'calendar' | 'ledger' | 'settings';

export type LedgerEntryType = 'income' | 'bill_payment' | 'expense';

export interface LedgerEntry {
  id: string;
  type: LedgerEntryType;
  date: IsoDate;
  title: string;
  subtitle?: string;
  category: string;
  paymentMethod?: string;
  amountCents: number; // positive for income, negative for outflows
  direction: 'in' | 'out';
  sourceId: string;
  occurrenceId?: string;
  notes?: string;
}
