<script setup lang="ts">
import { ref } from 'vue';
import type {
  DailyExpense,
  IncomeEntry,
  IsoDate,
  PayableRule,
  ResolvedPayableOccurrence,
} from '@/types/tracker';
import AppHeader from '@/components/layout/AppHeader.vue';
import ToastHost from '@/components/common/ToastHost.vue';
import OnboardingModal from '@/components/modals/OnboardingModal.vue';
import LogPaydayModal from '@/components/modals/LogPaydayModal.vue';
import PayableRuleModal from '@/components/modals/PayableRuleModal.vue';
import RecordPaymentModal from '@/components/modals/RecordPaymentModal.vue';
import ExpenseModal from '@/components/modals/ExpenseModal.vue';
import CommandCenterView from '@/views/CommandCenterView.vue';
import PayablesView from '@/views/PayablesView.vue';
import CalendarView from '@/views/CalendarView.vue';
import LedgerView from '@/views/LedgerView.vue';
import SettingsView from '@/views/SettingsView.vue';
import { useTrackerStore } from '@/stores/useTrackerStore';

const store = useTrackerStore();

// Payday modal state
const paydayModalOpen = ref(false);
const editingIncome = ref<IncomeEntry | null>(null);
const paydayDefaultWeek = ref<IsoDate | undefined>(undefined);

// Payable rule modal state
const ruleModalOpen = ref(false);
const editingRule = ref<PayableRule | null>(null);
const ruleDefaultDate = ref<IsoDate | undefined>(undefined);

// Record payment modal state
const paymentModalOpen = ref(false);
const activeOccurrence = ref<ResolvedPayableOccurrence | null>(null);

// Expense modal state
const expenseModalOpen = ref(false);
const editingExpense = ref<DailyExpense | null>(null);

function openPaydayModal(opts?: { weekStart?: IsoDate; editEntry?: IncomeEntry | null }) {
  editingIncome.value = opts?.editEntry ?? null;
  paydayDefaultWeek.value = opts?.weekStart;
  paydayModalOpen.value = true;
}

function openAddPayableModal(defaultDate?: IsoDate) {
  editingRule.value = null;
  ruleDefaultDate.value = defaultDate ?? store.selectedWeekStart;
  ruleModalOpen.value = true;
}

function openEditPayableModal(rule: PayableRule) {
  editingRule.value = rule;
  ruleDefaultDate.value = undefined;
  ruleModalOpen.value = true;
}

function openRecordPaymentModal(occurrence: ResolvedPayableOccurrence) {
  activeOccurrence.value = occurrence;
  paymentModalOpen.value = true;
}

function openAddExpenseModal() {
  editingExpense.value = null;
  expenseModalOpen.value = true;
}

function openEditExpenseModal(expense: DailyExpense) {
  editingExpense.value = expense;
  expenseModalOpen.value = true;
}
</script>

<template>
  <div class="flex min-h-screen flex-col bg-canvas text-ink">
    <AppHeader
      @open-payday="openPaydayModal()"
      @open-expense="openAddExpenseModal()"
    />

    <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 lg:px-8">
      <CommandCenterView
        v-if="store.activeTab === 'week'"
        @open-payday="openPaydayModal($event)"
        @open-add-payable="openAddPayableModal($event)"
        @open-payment-modal="openRecordPaymentModal($event)"
        @open-edit-expense="openEditExpenseModal($event)"
      />

      <PayablesView
        v-else-if="store.activeTab === 'payables'"
        @add-payable="openAddPayableModal()"
        @edit-payable="openEditPayableModal($event)"
      />

      <CalendarView
        v-else-if="store.activeTab === 'calendar'"
        @open-payment-modal="openRecordPaymentModal($event)"
        @add-payable-on-date="openAddPayableModal($event)"
      />

      <LedgerView
        v-else-if="store.activeTab === 'ledger'"
        @edit-income="openPaydayModal({ editEntry: $event })"
        @edit-expense="openEditExpenseModal($event)"
        @open-occurrence="openRecordPaymentModal($event)"
      />

      <SettingsView v-else-if="store.activeTab === 'settings'" />
    </main>

    <footer class="border-t border-line bg-surface/60 py-3 text-center text-xs text-muted">
      WeeklyPayTracker • Local-first browser storage • Use Settings → JSON Backup to archive snapshots
    </footer>

    <!-- Modals -->
    <OnboardingModal />

    <LogPaydayModal
      v-model:open="paydayModalOpen"
      :edit-entry="editingIncome"
      :default-week-start="paydayDefaultWeek"
    />

    <PayableRuleModal
      v-model:open="ruleModalOpen"
      :edit-rule="editingRule"
      :default-start-date="ruleDefaultDate"
    />

    <RecordPaymentModal
      v-model:open="paymentModalOpen"
      :occurrence="activeOccurrence"
    />

    <ExpenseModal
      v-model:open="expenseModalOpen"
      :edit-expense="editingExpense"
    />

    <ToastHost />
  </div>
</template>
