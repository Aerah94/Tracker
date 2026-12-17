import type {
  IsoDate,
  LedgerEntry,
  PayableInstanceOverride,
  PayableRule,
  TrackerState,
} from '@/types/tracker';
import { getPayWeekStart, isValidIsoDate, todayIso } from '@/domain/date';
import { centsToInputString } from '@/domain/money';
import { DEFAULT_PAYMENT_METHODS } from '@/domain/categories';
import {
  FREQUENCY_LABELS,
  getNextUnpaidDueDateForRule,
  getRulePaidInstallmentsCount,
} from '@/domain/recurrence';

export const STORAGE_KEY = 'weekly_pay_tracker_v1';
export const THEME_STORAGE_KEY = 'wpt-color-scheme';

export function createDefaultState(today: IsoDate = todayIso()): TrackerState {
  const currentWeekStart = getPayWeekStart(today, 1);
  return {
    schemaVersion: 1,
    settings: {
      schemaVersion: 1,
      startingBalanceCents: 0,
      balanceAnchorDate: currentWeekStart,
      paydayWeekday: 1,
      sourceCurrency: 'AUD',
      defaultWeeklyForeignCents: 80000, // A$800
      planningFxRate: 38.0,
      defaultFeePhpCents: 0,
      weeklySavingsTargetCents: 250000, // ₱2,500
      savingsTargetEnabled: false,
      lookaheadWeeks: 8,
      paymentMethods: [...DEFAULT_PAYMENT_METHODS],
      onboardingCompleted: false,
    },
    incomes: [],
    payableRules: [],
    payableOverrides: {},
    expenses: [],
  };
}

export function loadState(): TrackerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const result = validateImportedState(parsed);
    if (result.ok) return result.state;
  } catch {
    // Fallback to clean state if localStorage is unreadable or corrupt
  }
  return createDefaultState();
}

export function saveState(state: TrackerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist WeeklyPayTracker state:', err);
  }
}

export function validateImportedState(
  raw: unknown,
): { ok: true; state: TrackerState } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Backup file is not a valid JSON object.' };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    return { ok: false, error: 'Unsupported or missing schemaVersion (expected 1).' };
  }

  if (!obj.settings || typeof obj.settings !== 'object') {
    return { ok: false, error: 'Missing settings block in backup.' };
  }

  const s = obj.settings as Record<string, unknown>;
  if (
    typeof s.startingBalanceCents !== 'number' ||
    !Number.isFinite(s.startingBalanceCents) ||
    typeof s.balanceAnchorDate !== 'string' ||
    !isValidIsoDate(s.balanceAnchorDate) ||
    typeof s.paydayWeekday !== 'number' ||
    s.paydayWeekday < 1 ||
    s.paydayWeekday > 7 ||
    typeof s.planningFxRate !== 'number' ||
    s.planningFxRate <= 0
  ) {
    return { ok: false, error: 'Backup settings contain invalid numbers or dates.' };
  }

  if (
    !Array.isArray(obj.incomes) ||
    !Array.isArray(obj.payableRules) ||
    !Array.isArray(obj.expenses) ||
    !obj.payableOverrides ||
    typeof obj.payableOverrides !== 'object'
  ) {
    return { ok: false, error: 'Backup is missing incomes, payableRules, overrides, or expenses.' };
  }

  const normalized: TrackerState = {
    schemaVersion: 1,
    settings: {
      schemaVersion: 1,
      startingBalanceCents: Math.round(s.startingBalanceCents),
      balanceAnchorDate: s.balanceAnchorDate,
      paydayWeekday: Math.round(s.paydayWeekday),
      sourceCurrency:
        s.sourceCurrency === 'AUD' ||
        s.sourceCurrency === 'USD' ||
        s.sourceCurrency === 'GBP' ||
        s.sourceCurrency === 'EUR' ||
        s.sourceCurrency === 'SGD'
          ? s.sourceCurrency
          : 'AUD',
      defaultWeeklyForeignCents:
        typeof s.defaultWeeklyForeignCents === 'number'
          ? Math.max(0, Math.round(s.defaultWeeklyForeignCents))
          : 0,
      planningFxRate: s.planningFxRate,
      defaultFeePhpCents:
        typeof s.defaultFeePhpCents === 'number'
          ? Math.max(0, Math.round(s.defaultFeePhpCents))
          : 0,
      weeklySavingsTargetCents:
        typeof s.weeklySavingsTargetCents === 'number'
          ? Math.max(0, Math.round(s.weeklySavingsTargetCents))
          : 0,
      savingsTargetEnabled: Boolean(s.savingsTargetEnabled),
      lookaheadWeeks:
        typeof s.lookaheadWeeks === 'number'
          ? Math.max(4, Math.min(12, Math.round(s.lookaheadWeeks)))
          : 8,
      paymentMethods: Array.isArray(s.paymentMethods)
        ? s.paymentMethods.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
        : [...DEFAULT_PAYMENT_METHODS],
      onboardingCompleted:
        typeof s.onboardingCompleted === 'boolean' ? s.onboardingCompleted : true,
    },
    incomes: obj.incomes as TrackerState['incomes'],
    payableRules: obj.payableRules as TrackerState['payableRules'],
    payableOverrides: obj.payableOverrides as TrackerState['payableOverrides'],
    expenses: obj.expenses as TrackerState['expenses'],
  };

  return { ok: true, state: normalized };
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadJsonBackup(state: TrackerState, today: IsoDate = todayIso()): void {
  const filename = `weekly-pay-tracker-backup-${today}.json`;
  triggerDownload(filename, JSON.stringify(state, null, 2), 'application/json;charset=utf-8');
}

function csvCell(value: string | number | undefined | null): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function exportLedgerCsv(rows: LedgerEntry[], today: IsoDate = todayIso()): void {
  const headers = [
    'Date',
    'Type',
    'Title',
    'Details',
    'Category',
    'Payment Method',
    'Direction',
    'Amount (PHP)',
    'Notes',
  ];

  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    const typeLabel =
      row.type === 'income'
        ? 'Income'
        : row.type === 'bill_payment'
          ? 'Bill Payment'
          : 'Daily Expense';
    lines.push(
      [
        row.date,
        typeLabel,
        row.title,
        row.subtitle ?? '',
        row.category,
        row.paymentMethod ?? '',
        row.direction === 'in' ? 'Inflow' : 'Outflow',
        centsToInputString(row.amountCents, true),
        row.notes ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }

  triggerDownload(
    `weekly-pay-tracker-ledger-${today}.csv`,
    '\uFEFF' + lines.join('\r\n'),
    'text/csv;charset=utf-8',
  );
}

export function exportPayablesCsv(
  rules: PayableRule[],
  overrides: Record<string, PayableInstanceOverride>,
  today: IsoDate = todayIso(),
): void {
  const headers = [
    'Title',
    'Category',
    'Frequency',
    'Amount (PHP)',
    'Variable Estimate',
    'Next Unpaid Due Date',
    'Installments Progress',
    'Payment Method',
    'Autopay',
    'Status',
    'Notes',
  ];

  const lines = [headers.map(csvCell).join(',')];
  for (const rule of rules) {
    const next = getNextUnpaidDueDateForRule(rule, overrides, today);
    const paidCount = getRulePaidInstallmentsCount(rule, overrides);
    const instProgress =
      rule.totalInstallments && rule.totalInstallments > 0
        ? `${paidCount}/${rule.totalInstallments}`
        : '';

    lines.push(
      [
        rule.title,
        rule.category,
        FREQUENCY_LABELS[rule.frequency],
        centsToInputString(rule.defaultAmountCents, true),
        rule.isVariableAmount ? 'Yes' : 'No',
        next?.dueDate ?? '',
        instProgress,
        rule.paymentMethod ?? '',
        rule.autopay ? 'Yes' : 'No',
        rule.status,
        rule.notes ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }

  triggerDownload(
    `weekly-pay-tracker-payables-${today}.csv`,
    '\uFEFF' + lines.join('\r\n'),
    'text/csv;charset=utf-8',
  );
}
