import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import type {
  AppTab,
  DailyExpense,
  IncomeEntry,
  IsoDate,
  LedgerEntry,
  PayableRule,
  TrackerSettings,
  TrackerState,
} from '@/types/tracker';
import { compareDates, getPayWeekStart, todayIso } from '@/domain/date';
import { computeCashflowForecast, computeSingleWeekDetail } from '@/domain/cashflow';
import { getRulePaidInstallmentsCount, makeOccurrenceId } from '@/domain/recurrence';
import { createDefaultState, loadState, saveState } from '@/services/storage';
import { createSampleState } from '@/services/sampleData';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'info' | 'warning';
  message: string;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const useTrackerStore = defineStore('tracker', () => {
  const state = ref<TrackerState>(loadState());
  const today = ref<IsoDate>(todayIso());
  const activeTab = ref<AppTab>('week');
  const selectedWeekStart = ref<IsoDate>(
    getPayWeekStart(today.value, state.value.settings.paydayWeekday),
  );
  const toasts = ref<ToastMessage[]>([]);

  watch(
    state,
    (next) => {
      saveState(next);
    },
    { deep: true },
  );

  function pushToast(message: string, tone: ToastMessage['tone'] = 'success'): void {
    const id = makeId('toast');
    toasts.value.push({ id, message, tone });
    setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id);
    }, 4200);
  }

  function dismissToast(id: string): void {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  const forecast = computed(() => computeCashflowForecast(state.value, today.value));

  const selectedWeekDetail = computed(() =>
    computeSingleWeekDetail(state.value, selectedWeekStart.value, today.value),
  );

  const isViewingCurrentWeek = computed(
    () => selectedWeekStart.value === forecast.value.currentWeekStart,
  );

  const ledgerEntries = computed<LedgerEntry[]>(() => {
    const entries: LedgerEntry[] = [];
    const ruleMap = new Map(state.value.payableRules.map((r) => [r.id, r]));

    for (const inc of state.value.incomes) {
      entries.push({
        id: `inc:${inc.id}`,
        type: 'income',
        date: inc.receivedOn,
        title: inc.title,
        subtitle:
          inc.foreignAmountCents && inc.foreignCurrency && inc.fxRateUsed
            ? `${(inc.foreignAmountCents / 100).toFixed(2)} ${inc.foreignCurrency} @ ₱${inc.fxRateUsed.toFixed(2)}`
            : inc.kind === 'salary'
              ? 'Weekly Salary'
              : 'Extra Income',
        category: inc.kind === 'salary' ? 'Weekly Salary' : 'Extra Income',
        paymentMethod: inc.paymentMethod,
        amountCents: inc.netPhpCents,
        direction: 'in',
        sourceId: inc.id,
        notes: inc.notes,
      });
    }

    for (const override of Object.values(state.value.payableOverrides)) {
      const rule = ruleMap.get(override.ruleId);
      for (const payment of override.payments) {
        entries.push({
          id: `pay:${payment.id}`,
          type: 'bill_payment',
          date: payment.paidOn,
          title: rule?.title ?? 'Payable Payment',
          subtitle: `Due ${override.dueDate}`,
          category: rule?.category ?? 'Other',
          paymentMethod: payment.paymentMethod ?? rule?.paymentMethod,
          amountCents: -payment.amountCents,
          direction: 'out',
          sourceId: payment.id,
          occurrenceId: override.id,
          notes: payment.notes,
        });
      }
    }

    for (const exp of state.value.expenses) {
      entries.push({
        id: `exp:${exp.id}`,
        type: 'expense',
        date: exp.occurredOn,
        title: exp.title,
        category: exp.category,
        paymentMethod: exp.paymentMethod,
        amountCents: -exp.amountCents,
        direction: 'out',
        sourceId: exp.id,
        notes: exp.notes,
      });
    }

    return entries.sort((a, b) => compareDates(b.date, a.date));
  });

  function selectWeek(weekStart: IsoDate): void {
    selectedWeekStart.value = getPayWeekStart(
      weekStart,
      state.value.settings.paydayWeekday,
    );
  }

  function jumpToWeek(weekStart: IsoDate): void {
    selectWeek(weekStart);
    activeTab.value = 'week';
  }

  function resetToCurrentWeek(): void {
    selectedWeekStart.value = forecast.value.currentWeekStart;
  }

  function syncRuleInstallmentCompletion(ruleId: string): void {
    const rule = state.value.payableRules.find((r) => r.id === ruleId);
    if (!rule || !rule.totalInstallments || rule.totalInstallments <= 0) return;

    const paidCount = getRulePaidInstallmentsCount(rule, state.value.payableOverrides);
    if (paidCount >= rule.totalInstallments && rule.status === 'active') {
      rule.status = 'completed';
    } else if (paidCount < rule.totalInstallments && rule.status === 'completed') {
      rule.status = 'active';
    }
  }

  function updateSettings(patch: Partial<TrackerSettings>): void {
    const prevWeekday = state.value.settings.paydayWeekday;
    state.value.settings = {
      ...state.value.settings,
      ...patch,
      schemaVersion: 1,
    };
    if (patch.paydayWeekday && patch.paydayWeekday !== prevWeekday) {
      selectedWeekStart.value = getPayWeekStart(
        today.value,
        state.value.settings.paydayWeekday,
      );
    }
  }

  function completeOnboarding(params: {
    startingBalanceCents: number;
    balanceAnchorDate: IsoDate;
    paydayWeekday: number;
    sourceCurrency: TrackerSettings['sourceCurrency'];
    defaultWeeklyForeignCents: number;
    planningFxRate: number;
    defaultFeePhpCents: number;
    savingsTargetEnabled: boolean;
    weeklySavingsTargetCents: number;
    alreadyReceivedThisWeek?: boolean;
    thisWeekNetPhpCents?: number;
  }): void {
    const wkStart = getPayWeekStart(today.value, params.paydayWeekday);
    state.value.settings = {
      ...state.value.settings,
      startingBalanceCents: params.startingBalanceCents,
      balanceAnchorDate: params.balanceAnchorDate,
      paydayWeekday: params.paydayWeekday,
      sourceCurrency: params.sourceCurrency,
      defaultWeeklyForeignCents: params.defaultWeeklyForeignCents,
      planningFxRate: params.planningFxRate,
      defaultFeePhpCents: params.defaultFeePhpCents,
      savingsTargetEnabled: params.savingsTargetEnabled,
      weeklySavingsTargetCents: params.weeklySavingsTargetCents,
      onboardingCompleted: true,
    };

    if (params.alreadyReceivedThisWeek && params.thisWeekNetPhpCents && params.thisWeekNetPhpCents > 0) {
      const fx =
        params.defaultWeeklyForeignCents > 0
          ? Math.round((params.thisWeekNetPhpCents / params.defaultWeeklyForeignCents) * 10000) / 10000
          : params.planningFxRate;

      state.value.incomes.push({
        id: makeId('inc'),
        kind: 'salary',
        weekStart: wkStart,
        receivedOn: wkStart,
        title: `Weekly Salary (${params.sourceCurrency} → PHP)`,
        foreignAmountCents: params.defaultWeeklyForeignCents || undefined,
        foreignCurrency: params.defaultWeeklyForeignCents ? params.sourceCurrency : undefined,
        fxRateUsed: fx,
        transferFeePhpCents: params.defaultFeePhpCents || 0,
        netPhpCents: params.thisWeekNetPhpCents,
        paymentMethod: state.value.settings.paymentMethods[0],
        notes: 'Initial setup payday entry',
        createdAt: new Date().toISOString(),
      });
    }

    selectedWeekStart.value = wkStart;
    pushToast('Tracker workspace is ready!', 'success');
  }

  function addIncome(
    payload: Omit<IncomeEntry, 'id' | 'createdAt' | 'weekStart'> & { weekStart?: IsoDate },
  ): void {
    const weekStart =
      payload.weekStart ??
      getPayWeekStart(payload.receivedOn, state.value.settings.paydayWeekday);

    state.value.incomes.push({
      ...payload,
      id: makeId('inc'),
      weekStart,
      createdAt: new Date().toISOString(),
    });
    pushToast(`Logged ${payload.title}`, 'success');
  }

  function updateIncome(id: string, patch: Partial<Omit<IncomeEntry, 'id' | 'createdAt'>>): void {
    const idx = state.value.incomes.findIndex((i) => i.id === id);
    if (idx === -1) return;
    const merged = { ...state.value.incomes[idx], ...patch };
    if (patch.receivedOn && !patch.weekStart) {
      merged.weekStart = getPayWeekStart(
        patch.receivedOn,
        state.value.settings.paydayWeekday,
      );
    }
    state.value.incomes[idx] = merged;
    pushToast('Updated income entry', 'success');
  }

  function deleteIncome(id: string): void {
    state.value.incomes = state.value.incomes.filter((i) => i.id !== id);
    pushToast('Income entry removed', 'info');
  }

  function addPayableRule(
    payload: Omit<PayableRule, 'id' | 'createdAt' | 'status'> & {
      status?: PayableRule['status'];
    },
  ): PayableRule {
    const created: PayableRule = {
      ...payload,
      id: makeId('rule'),
      status: payload.status ?? 'active',
      createdAt: new Date().toISOString(),
    };
    state.value.payableRules.push(created);
    pushToast(`Added payable "${created.title}"`, 'success');
    return created;
  }

  function updatePayableRule(
    id: string,
    patch: Partial<Omit<PayableRule, 'id' | 'createdAt'>>,
  ): void {
    const idx = state.value.payableRules.findIndex((r) => r.id === id);
    if (idx === -1) return;
    state.value.payableRules[idx] = { ...state.value.payableRules[idx], ...patch };
    syncRuleInstallmentCompletion(id);
    pushToast(`Updated "${state.value.payableRules[idx].title}"`, 'success');
  }

  function togglePayableRuleStatus(id: string): void {
    const rule = state.value.payableRules.find((r) => r.id === id);
    if (!rule) return;
    if (rule.status === 'active') {
      rule.status = 'paused';
      pushToast(`Paused "${rule.title}"`, 'info');
    } else {
      rule.status = 'active';
      pushToast(`Resumed "${rule.title}"`, 'success');
    }
  }

  function deletePayableRule(id: string): void {
    const rule = state.value.payableRules.find((r) => r.id === id);
    state.value.payableRules = state.value.payableRules.filter((r) => r.id !== id);
    for (const [key, override] of Object.entries(state.value.payableOverrides)) {
      if (override.ruleId === id) {
        delete state.value.payableOverrides[key];
      }
    }
    pushToast(`Deleted payable "${rule?.title ?? 'item'}"`, 'info');
  }

  function ensureOverride(
    ruleId: string,
    occurrenceIndex: number,
    dueDate: IsoDate,
  ) {
    const id = makeOccurrenceId(ruleId, occurrenceIndex);
    if (!state.value.payableOverrides[id]) {
      state.value.payableOverrides[id] = {
        id,
        ruleId,
        occurrenceIndex,
        dueDate,
        payments: [],
      };
    }
    return state.value.payableOverrides[id];
  }

  function quickMarkPaid(params: {
    ruleId: string;
    occurrenceIndex: number;
    dueDate: IsoDate;
    remainingCents: number;
    paymentMethod?: string;
    paidOn?: IsoDate;
  }): void {
    if (params.remainingCents <= 0) return;
    const override = ensureOverride(
      params.ruleId,
      params.occurrenceIndex,
      params.dueDate,
    );
    override.skipped = false;
    override.payments.push({
      id: makeId('pay'),
      amountCents: params.remainingCents,
      paidOn: params.paidOn ?? today.value,
      paymentMethod: params.paymentMethod,
      createdAt: new Date().toISOString(),
    });
    syncRuleInstallmentCompletion(params.ruleId);
    const rule = state.value.payableRules.find((r) => r.id === params.ruleId);
    pushToast(`Marked "${rule?.title ?? 'Bill'}" paid`, 'success');
  }

  function recordPayablePayment(params: {
    ruleId: string;
    occurrenceIndex: number;
    dueDate: IsoDate;
    effectiveAmountCents: number;
    updateRuleDefault?: boolean;
    paymentAmountCents: number;
    paidOn: IsoDate;
    paymentMethod?: string;
    notes?: string;
  }): void {
    const rule = state.value.payableRules.find((r) => r.id === params.ruleId);
    const override = ensureOverride(
      params.ruleId,
      params.occurrenceIndex,
      params.dueDate,
    );

    override.skipped = false;
    if (rule && params.effectiveAmountCents !== rule.defaultAmountCents) {
      override.overrideAmountCents = params.effectiveAmountCents;
    } else if (rule && params.effectiveAmountCents === rule.defaultAmountCents) {
      delete override.overrideAmountCents;
    }

    if (rule && params.updateRuleDefault) {
      rule.defaultAmountCents = params.effectiveAmountCents;
      delete override.overrideAmountCents;
    }

    if (params.paymentAmountCents > 0) {
      override.payments.push({
        id: makeId('pay'),
        amountCents: params.paymentAmountCents,
        paidOn: params.paidOn,
        paymentMethod: params.paymentMethod,
        notes: params.notes,
        createdAt: new Date().toISOString(),
      });
    }

    syncRuleInstallmentCompletion(params.ruleId);
    pushToast(
      params.paymentAmountCents > 0
        ? `Recorded payment for "${rule?.title ?? 'Payable'}"`
        : `Updated bill amount for "${rule?.title ?? 'Payable'}"`,
      'success',
    );
  }

  function deletePayablePayment(occurrenceId: string, paymentId: string): void {
    const override = state.value.payableOverrides[occurrenceId];
    if (!override) return;
    override.payments = override.payments.filter((p) => p.id !== paymentId);
    const ruleId = override.ruleId;
    if (
      override.payments.length === 0 &&
      override.overrideAmountCents === undefined &&
      !override.skipped &&
      !override.notes
    ) {
      delete state.value.payableOverrides[occurrenceId];
    }
    syncRuleInstallmentCompletion(ruleId);
    pushToast('Removed bill payment', 'info');
  }

  function toggleSkipOccurrence(
    ruleId: string,
    occurrenceIndex: number,
    dueDate: IsoDate,
  ): void {
    const override = ensureOverride(ruleId, occurrenceIndex, dueDate);
    override.skipped = !override.skipped;
    if (!override.skipped && override.payments.length === 0 && override.overrideAmountCents === undefined) {
      delete state.value.payableOverrides[override.id];
    }
    pushToast(override.skipped ? 'Skipped this cycle' : 'Restored cycle', 'info');
  }

  function addExpense(payload: Omit<DailyExpense, 'id' | 'createdAt'>): void {
    state.value.expenses.push({
      ...payload,
      id: makeId('exp'),
      createdAt: new Date().toISOString(),
    });
    pushToast(`Logged "${payload.title}"`, 'success');
  }

  function updateExpense(
    id: string,
    patch: Partial<Omit<DailyExpense, 'id' | 'createdAt'>>,
  ): void {
    const idx = state.value.expenses.findIndex((e) => e.id === id);
    if (idx === -1) return;
    state.value.expenses[idx] = { ...state.value.expenses[idx], ...patch };
    pushToast('Updated expense', 'success');
  }

  function deleteExpense(id: string): void {
    state.value.expenses = state.value.expenses.filter((e) => e.id !== id);
    pushToast('Removed expense', 'info');
  }

  function addPaymentMethod(name: string): void {
    const clean = name.trim();
    if (!clean) return;
    if (!state.value.settings.paymentMethods.some((m) => m.toLowerCase() === clean.toLowerCase())) {
      state.value.settings.paymentMethods.push(clean);
      pushToast(`Added payment method "${clean}"`, 'success');
    }
  }

  function removePaymentMethod(name: string): void {
    state.value.settings.paymentMethods = state.value.settings.paymentMethods.filter(
      (m) => m !== name,
    );
  }

  function importBackup(newState: TrackerState): void {
    state.value = newState;
    selectedWeekStart.value = getPayWeekStart(
      today.value,
      newState.settings.paydayWeekday,
    );
    pushToast('Restored backup successfully', 'success');
  }

  function loadSampleData(): void {
    const sample = createSampleState(today.value);
    state.value = sample;
    selectedWeekStart.value = getPayWeekStart(
      today.value,
      sample.settings.paydayWeekday,
    );
    pushToast('Loaded realistic weekly sample data', 'success');
  }

  function resetAllData(skipOnboarding = false): void {
    const fresh = createDefaultState(today.value);
    fresh.settings.onboardingCompleted = skipOnboarding;
    state.value = fresh;
    selectedWeekStart.value = getPayWeekStart(
      today.value,
      fresh.settings.paydayWeekday,
    );
    pushToast('All data cleared', 'info');
  }

  return {
    state,
    today,
    activeTab,
    selectedWeekStart,
    selectedWeekDetail,
    isViewingCurrentWeek,
    forecast,
    ledgerEntries,
    toasts,
    pushToast,
    dismissToast,
    selectWeek,
    jumpToWeek,
    resetToCurrentWeek,
    updateSettings,
    completeOnboarding,
    addIncome,
    updateIncome,
    deleteIncome,
    addPayableRule,
    updatePayableRule,
    togglePayableRuleStatus,
    deletePayableRule,
    quickMarkPaid,
    recordPayablePayment,
    deletePayablePayment,
    toggleSkipOccurrence,
    addExpense,
    updateExpense,
    deleteExpense,
    addPaymentMethod,
    removePaymentMethod,
    importBackup,
    loadSampleData,
    resetAllData,
  };
});
