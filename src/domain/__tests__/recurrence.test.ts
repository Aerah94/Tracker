import { describe, expect, it } from 'vitest';
import type { PayableInstanceOverride, PayableRule } from '@/types/tracker';
import {
  generateOccurrencesInRange,
  getOccurrenceDueDate,
  getRulePaidInstallmentsCount,
} from '@/domain/recurrence';

const baseRule = (overrides: Partial<PayableRule>): PayableRule => ({
  id: 'rule-1',
  title: 'Test Bill',
  category: 'Utilities',
  defaultAmountCents: 150000,
  isVariableAmount: false,
  frequency: 'monthly',
  startDate: '2026-01-15',
  status: 'active',
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

describe('recurrence engine', () => {
  it('generates semi-monthly 15th & 30th dates with February clamping', () => {
    const rule = baseRule({
      frequency: 'semi-monthly',
      startDate: '2026-01-30',
      semiMonthlySecondDay: 15,
    });
    expect(getOccurrenceDueDate(rule, 0)).toBe('2026-01-30');
    expect(getOccurrenceDueDate(rule, 1)).toBe('2026-02-15');
    expect(getOccurrenceDueDate(rule, 2)).toBe('2026-02-28');
    expect(getOccurrenceDueDate(rule, 3)).toBe('2026-03-15');
    expect(getOccurrenceDueDate(rule, 4)).toBe('2026-03-30');
  });

  it('respects installment offsets and stops cleanly at totalInstallments', () => {
    const rule = baseRule({
      frequency: 'monthly',
      startDate: '2026-10-05',
      totalInstallments: 6,
      paidInstallmentsOffset: 4,
    });
    // Remaining installments: #5 (index 0) and #6 (index 1)
    const occs = generateOccurrencesInRange({
      rules: [rule],
      overrides: {},
      rangeStart: '2026-10-01',
      rangeEnd: '2027-06-01',
      today: '2026-10-01',
      paydayWeekday: 1,
    });
    expect(occs).toHaveLength(2);
    expect(occs[0].installmentNumber).toBe(5);
    expect(occs[0].totalInstallments).toBe(6);
    expect(occs[1].installmentNumber).toBe(6);
    expect(occs[1].dueDate).toBe('2026-11-05');
  });

  it('applies variable amount overrides, partial payments, and skipped status', () => {
    const rule = baseRule({
      id: 'meralco',
      isVariableAmount: true,
      defaultAmountCents: 450000,
      startDate: '2026-12-18',
    });

    const overrides: Record<string, PayableInstanceOverride> = {
      'meralco::0': {
        id: 'meralco::0',
        ruleId: 'meralco',
        occurrenceIndex: 0,
        dueDate: '2026-12-18',
        overrideAmountCents: 520000, // confirmed bill ₱5,200
        payments: [
          {
            id: 'p1',
            amountCents: 200000,
            paidOn: '2026-12-16',
            createdAt: '2026-12-16T00:00:00Z',
          },
        ],
      },
      'meralco::1': {
        id: 'meralco::1',
        ruleId: 'meralco',
        occurrenceIndex: 1,
        dueDate: '2027-01-18',
        payments: [],
        skipped: true,
      },
    };

    const occs = generateOccurrencesInRange({
      rules: [rule],
      overrides,
      rangeStart: '2026-12-01',
      rangeEnd: '2027-02-01',
      today: '2026-12-16',
      paydayWeekday: 1,
    });

    expect(occs[0].effectiveAmountCents).toBe(520000);
    expect(occs[0].paidTotalCents).toBe(200000);
    expect(occs[0].remainingCents).toBe(320000);
    expect(occs[0].status).toBe('partial');

    expect(occs[1].status).toBe('skipped');
    expect(occs[1].remainingCents).toBe(0);
  });

  it('counts completed installments including offset', () => {
    const rule = baseRule({
      id: 'loan',
      totalInstallments: 12,
      paidInstallmentsOffset: 3,
      defaultAmountCents: 200000,
    });
    const overrides: Record<string, PayableInstanceOverride> = {
      'loan::0': {
        id: 'loan::0',
        ruleId: 'loan',
        occurrenceIndex: 0,
        dueDate: '2026-01-15',
        payments: [
          { id: 'p1', amountCents: 200000, paidOn: '2026-01-14', createdAt: '' },
        ],
      },
    };
    expect(getRulePaidInstallmentsCount(rule, overrides)).toBe(4);
  });
});
