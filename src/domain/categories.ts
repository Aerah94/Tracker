import type { ExpenseCategory } from '@/types/tracker';

export interface CategoryMeta {
  label: ExpenseCategory;
  badgeClass: string;
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Housing',
  'Utilities',
  'Groceries',
  'Food & Dining',
  'Transportation',
  'Internet & Mobile',
  'Credit Cards',
  'Loans & Installments',
  'Subscriptions',
  'Healthcare',
  'Insurance & Gov',
  'Family & Remittance',
  'Personal & Shopping',
  'Other',
];

export const DEFAULT_PAYMENT_METHODS: string[] = [
  'BDO',
  'BPI',
  'GCash',
  'Maya',
  'Cash',
  'Credit Card',
  'Wise / Bank Transfer',
];

export const CATEGORY_COLOR_MAP: Record<ExpenseCategory, string> = {
  Housing: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300',
  Utilities: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  Groceries: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  'Food & Dining': 'bg-orange-500/12 text-orange-700 dark:text-orange-300',
  Transportation: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  'Internet & Mobile': 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
  'Credit Cards': 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  'Loans & Installments': 'bg-purple-500/12 text-purple-700 dark:text-purple-300',
  Subscriptions: 'bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300',
  Healthcare: 'bg-teal-500/12 text-teal-700 dark:text-teal-300',
  'Insurance & Gov': 'bg-blue-500/12 text-blue-700 dark:text-blue-300',
  'Family & Remittance': 'bg-pink-500/12 text-pink-700 dark:text-pink-300',
  'Personal & Shopping': 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
  Other: 'bg-slate-500/12 text-slate-600 dark:text-slate-300',
};
