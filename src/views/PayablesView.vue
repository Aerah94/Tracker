<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-vue-next';
import type { PayableFrequency, PayableRule } from '@/types/tracker';
import CategoryIcon from '@/components/common/CategoryIcon.vue';
import StatusPill from '@/components/common/StatusPill.vue';
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import {
  FREQUENCY_LABELS,
  computeMonthlyEquivalentCents,
  getNextUnpaidDueDateForRule,
  getRulePaidInstallmentsCount,
} from '@/domain/recurrence';
import { formatShortDate } from '@/domain/date';
import { formatPhp } from '@/domain/money';
import { useTrackerStore } from '@/stores/useTrackerStore';

const emit = defineEmits<{
  addPayable: [];
  editPayable: [rule: PayableRule];
}>();

const store = useTrackerStore();

const statusFilter = ref<'all' | 'active' | 'paused' | 'completed'>('active');
const freqFilter = ref<'all' | PayableFrequency>('all');
const searchQuery = ref('');
const ruleToDelete = ref<PayableRule | null>(null);

const filteredRules = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return store.state.payableRules.filter((r) => {
    if (statusFilter.value !== 'all' && r.status !== statusFilter.value) return false;
    if (freqFilter.value !== 'all' && r.frequency !== freqFilter.value) return false;
    if (q) {
      const hay = `${r.title} ${r.category} ${r.paymentMethod ?? ''} ${r.notes ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

const monthlyEquivalentCents = computed(() =>
  store.state.payableRules.reduce(
    (sum, r) => sum + computeMonthlyEquivalentCents(r),
    0,
  ),
);

const activeRulesCount = computed(
  () => store.state.payableRules.filter((r) => r.status === 'active').length,
);

const totalInstallmentRemainingCents = computed(() => {
  let total = 0;
  for (const r of store.state.payableRules) {
    if (r.status !== 'active' || !r.totalInstallments) continue;
    const paid = getRulePaidInstallmentsCount(r, store.state.payableOverrides);
    const left = Math.max(0, r.totalInstallments - paid);
    total += left * r.defaultAmountCents;
  }
  return total;
});

function nextDueInfo(rule: PayableRule) {
  return getNextUnpaidDueDateForRule(
    rule,
    store.state.payableOverrides,
    store.today,
    store.state.settings.balanceAnchorDate,
  );
}

function installmentProgress(rule: PayableRule): string {
  if (!rule.totalInstallments) return '—';
  const paid = getRulePaidInstallmentsCount(rule, store.state.payableOverrides);
  return `${paid} / ${rule.totalInstallments}`;
}
</script>

<template>
  <div class="space-y-5">
    <!-- Summary Strip -->
    <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
      <div class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted">
          Monthly Equivalent Bills
        </span>
        <p class="mt-1 text-2xl font-bold text-ink tabular-nums">
          {{ formatPhp(monthlyEquivalentCents) }}
        </p>
        <p class="mt-0.5 text-xs text-muted">
          Normalized recurring payables per month
        </p>
      </div>

      <div class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted">
          Active Payables
        </span>
        <p class="mt-1 text-2xl font-bold text-ink tabular-nums">
          {{ activeRulesCount }}
        </p>
        <p class="mt-0.5 text-xs text-muted">
          {{ store.state.payableRules.length }} total rules configured
        </p>
      </div>

      <div class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted">
          Installments Remaining
        </span>
        <p class="mt-1 text-2xl font-bold text-ink tabular-nums">
          {{ formatPhp(totalInstallmentRemainingCents) }}
        </p>
        <p class="mt-0.5 text-xs text-muted">
          Total payoff left on fixed-term plans
        </p>
      </div>
    </div>

    <!-- Filters & Action Header -->
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative">
          <Search
            class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Search payables..."
            aria-label="Search payables"
            class="w-48 rounded-xl border border-line bg-surface-alt/50 py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none sm:w-56"
          />
        </div>

        <select
          v-model="statusFilter"
          aria-label="Filter by status"
          class="rounded-xl border border-line bg-surface-alt/50 px-2.5 py-1.5 text-xs font-medium text-ink"
        >
          <option value="active">Active Only</option>
          <option value="paused">Paused</option>
          <option value="completed">Completed</option>
          <option value="all">All Statuses</option>
        </select>

        <select
          v-model="freqFilter"
          aria-label="Filter by frequency"
          class="rounded-xl border border-line bg-surface-alt/50 px-2.5 py-1.5 text-xs font-medium text-ink"
        >
          <option value="all">All Schedules</option>
          <option v-for="(label, key) in FREQUENCY_LABELS" :key="key" :value="key">
            {{ label }}
          </option>
        </select>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
        @click="emit('addPayable')"
      >
        <Plus class="h-3.5 w-3.5" aria-hidden="true" />
        New Payable
      </button>
    </div>

    <!-- Responsive Semantic Table -->
    <div
      tabindex="0"
      role="region"
      aria-labelledby="payables-table-title"
      class="table-wrapper"
    >
      <table class="responsive-table">
        <caption id="payables-table-title" class="visually-hidden">
          Configured recurring and one-off payables
        </caption>
        <thead>
          <tr class="text-xs font-semibold uppercase tracking-wide text-muted">
            <th scope="col">Payable</th>
            <th scope="col">Schedule</th>
            <th scope="col">Amount</th>
            <th scope="col">Next Unpaid Due</th>
            <th scope="col">Installments</th>
            <th scope="col">Method</th>
            <th scope="col">Status</th>
            <th scope="col" class="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="filteredRules.length === 0">
            <td colspan="8" class="py-10 text-center text-sm text-muted">
              No payables match your filters. Click "New Payable" to add a bill or installment.
            </td>
          </tr>

          <tr v-for="rule in filteredRules" :key="rule.id">
            <th scope="row" class="font-semibold text-ink">
              <div class="flex items-center gap-2.5">
                <CategoryIcon :category="rule.category" size="sm" />
                <div>
                  <span class="block text-sm font-semibold text-ink">{{ rule.title }}</span>
                  <span class="block text-[11px] font-normal text-muted">{{ rule.category }}</span>
                </div>
              </div>
            </th>

            <td data-label="Schedule" class="text-xs text-ink">
              {{ FREQUENCY_LABELS[rule.frequency] }}
            </td>

            <td data-label="Amount" class="font-semibold text-ink tabular-nums">
              {{ formatPhp(rule.defaultAmountCents) }}
              <span
                v-if="rule.isVariableAmount"
                class="ml-1 rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-semibold text-warning-ink"
              >
                Est.
              </span>
            </td>

            <td data-label="Next Unpaid Due" class="text-xs text-ink">
              <template v-if="nextDueInfo(rule)">
                <span class="font-medium">{{ formatShortDate(nextDueInfo(rule)!.dueDate) }}</span>
              </template>
              <span v-else class="text-muted">—</span>
            </td>

            <td data-label="Installments" class="text-xs text-ink tabular-nums">
              {{ installmentProgress(rule) }}
            </td>

            <td data-label="Method" class="text-xs text-muted">
              {{ rule.paymentMethod || '—' }}
            </td>

            <td data-label="Status">
              <StatusPill :status="rule.status" />
            </td>

            <td data-label="Actions" class="text-right">
              <div class="inline-flex items-center justify-end gap-1">
                <button
                  type="button"
                  title="Edit payable rule"
                  aria-label="Edit payable"
                  class="rounded-lg p-1.5 text-muted transition hover:bg-surface-hover hover:text-ink"
                  @click="emit('editPayable', rule)"
                >
                  <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  v-if="rule.status !== 'completed'"
                  type="button"
                  :title="rule.status === 'active' ? 'Pause payable' : 'Resume payable'"
                  :aria-label="rule.status === 'active' ? 'Pause payable' : 'Resume payable'"
                  class="rounded-lg p-1.5 text-muted transition hover:bg-surface-hover hover:text-ink"
                  @click="store.togglePayableRuleStatus(rule.id)"
                >
                  <Pause v-if="rule.status === 'active'" class="h-3.5 w-3.5" aria-hidden="true" />
                  <Play v-else class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title="Delete payable"
                  aria-label="Delete payable"
                  class="rounded-lg p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger"
                  @click="ruleToDelete = rule"
                >
                  <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ConfirmDialog
      :open="Boolean(ruleToDelete)"
      title="Delete Payable Rule?"
      :message="`This will permanently remove '${ruleToDelete?.title ?? ''}' and all of its recorded payment history.`"
      confirm-label="Delete Payable"
      @update:open="(val) => { if (!val) ruleToDelete = null; }"
      @confirm="() => { if (ruleToDelete) store.deletePayableRule(ruleToDelete.id); }"
    />
  </div>
</template>
