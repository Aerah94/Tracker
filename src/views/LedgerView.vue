<script setup lang="ts">
import { computed, ref } from 'vue';
import { Download, Pencil, Search, Trash2 } from 'lucide-vue-next';
import type {
  DailyExpense,
  IncomeEntry,
  LedgerEntry,
  LedgerEntryType,
  ResolvedPayableOccurrence,
} from '@/types/tracker';
import CategoryIcon from '@/components/common/CategoryIcon.vue';
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import { EXPENSE_CATEGORIES } from '@/domain/categories';
import { compareDates, formatShortDate } from '@/domain/date';
import { formatPhp } from '@/domain/money';
import { buildResolvedOccurrence } from '@/domain/recurrence';
import { exportLedgerCsv } from '@/services/storage';
import { useTrackerStore } from '@/stores/useTrackerStore';

const emit = defineEmits<{
  editIncome: [entry: IncomeEntry];
  editExpense: [expense: DailyExpense];
  openOccurrence: [occurrence: ResolvedPayableOccurrence];
}>();

const store = useTrackerStore();

const typeFilter = ref<'all' | LedgerEntryType>('all');
const categoryFilter = ref<string>('all');
const methodFilter = ref<string>('all');
const dateFrom = ref('');
const dateTo = ref('');
const searchQuery = ref('');
const entryToDelete = ref<LedgerEntry | null>(null);

const filteredEntries = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return store.ledgerEntries.filter((entry) => {
    if (typeFilter.value !== 'all' && entry.type !== typeFilter.value) return false;
    if (categoryFilter.value !== 'all' && entry.category !== categoryFilter.value) return false;
    if (methodFilter.value !== 'all' && (entry.paymentMethod ?? '') !== methodFilter.value) {
      return false;
    }
    if (dateFrom.value && compareDates(entry.date, dateFrom.value) < 0) return false;
    if (dateTo.value && compareDates(entry.date, dateTo.value) > 0) return false;
    if (q) {
      const hay = `${entry.title} ${entry.subtitle ?? ''} ${entry.category} ${entry.paymentMethod ?? ''} ${entry.notes ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

const summary = computed(() => {
  let inflows = 0;
  let outflows = 0;
  for (const row of filteredEntries.value) {
    if (row.amountCents >= 0) inflows += row.amountCents;
    else outflows += Math.abs(row.amountCents);
  }
  return { inflows, outflows, net: inflows - outflows };
});

function clearFilters() {
  typeFilter.value = 'all';
  categoryFilter.value = 'all';
  methodFilter.value = 'all';
  dateFrom.value = '';
  dateTo.value = '';
  searchQuery.value = '';
}

function handleEdit(entry: LedgerEntry) {
  if (entry.type === 'income') {
    const inc = store.state.incomes.find((i) => i.id === entry.sourceId);
    if (inc) emit('editIncome', inc);
  } else if (entry.type === 'expense') {
    const exp = store.state.expenses.find((e) => e.id === entry.sourceId);
    if (exp) emit('editExpense', exp);
  } else if (entry.type === 'bill_payment' && entry.occurrenceId) {
    const ov = store.state.payableOverrides[entry.occurrenceId];
    const rule = ov ? store.state.payableRules.find((r) => r.id === ov.ruleId) : null;
    if (ov && rule) {
      emit(
        'openOccurrence',
        buildResolvedOccurrence({
          rule,
          occurrenceIndex: ov.occurrenceIndex,
          dueDate: ov.dueDate,
          override: ov,
          today: store.today,
          paydayWeekday: store.state.settings.paydayWeekday,
        }),
      );
    }
  }
}

function executeDelete(entry: LedgerEntry) {
  if (entry.type === 'income') {
    store.deleteIncome(entry.sourceId);
  } else if (entry.type === 'expense') {
    store.deleteExpense(entry.sourceId);
  } else if (entry.type === 'bill_payment' && entry.occurrenceId) {
    store.deletePayablePayment(entry.occurrenceId, entry.sourceId);
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- Summary Strip -->
    <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
      <div class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted">
          Filtered Inflows
        </span>
        <p class="mt-1 text-2xl font-bold text-success tabular-nums">
          {{ formatPhp(summary.inflows, { signed: true }) }}
        </p>
      </div>
      <div class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted">
          Filtered Outflows
        </span>
        <p class="mt-1 text-2xl font-bold text-ink tabular-nums">
          -{{ formatPhp(summary.outflows) }}
        </p>
      </div>
      <div class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted">
          Net Cashflow ({{ filteredEntries.length }} items)
        </span>
        <p
          :class="[
            'mt-1 text-2xl font-bold tabular-nums',
            summary.net < 0 ? 'text-danger' : 'text-ink',
          ]"
        >
          {{ formatPhp(summary.net, { signed: true }) }}
        </p>
      </div>
    </div>

    <!-- Filters Bar -->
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
            placeholder="Search ledger..."
            aria-label="Search ledger"
            class="w-44 rounded-xl border border-line bg-surface-alt/50 py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none sm:w-52"
          />
        </div>

        <select
          v-model="typeFilter"
          aria-label="Filter by transaction type"
          class="rounded-xl border border-line bg-surface-alt/50 px-2.5 py-1.5 text-xs font-medium text-ink"
        >
          <option value="all">All Types</option>
          <option value="income">Salary &amp; Income</option>
          <option value="bill_payment">Bill Payments</option>
          <option value="expense">Everyday Expenses</option>
        </select>

        <select
          v-model="categoryFilter"
          aria-label="Filter by category"
          class="rounded-xl border border-line bg-surface-alt/50 px-2.5 py-1.5 text-xs font-medium text-ink"
        >
          <option value="all">All Categories</option>
          <option value="Weekly Salary">Weekly Salary</option>
          <option value="Extra Income">Extra Income</option>
          <option v-for="cat in EXPENSE_CATEGORIES" :key="cat" :value="cat">
            {{ cat }}
          </option>
        </select>

        <select
          v-model="methodFilter"
          aria-label="Filter by payment method"
          class="rounded-xl border border-line bg-surface-alt/50 px-2.5 py-1.5 text-xs font-medium text-ink"
        >
          <option value="all">All Methods</option>
          <option
            v-for="m in store.state.settings.paymentMethods"
            :key="m"
            :value="m"
          >
            {{ m }}
          </option>
        </select>

        <input
          v-model="dateFrom"
          type="date"
          aria-label="From date"
          class="rounded-xl border border-line bg-surface-alt/50 px-2.5 py-1.5 text-xs text-ink"
        />
        <input
          v-model="dateTo"
          type="date"
          aria-label="To date"
          class="rounded-xl border border-line bg-surface-alt/50 px-2.5 py-1.5 text-xs text-ink"
        />

        <button
          type="button"
          class="rounded-xl px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surface-alt hover:text-ink"
          @click="clearFilters"
        >
          Clear
        </button>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-alt px-3 py-2 text-xs font-semibold text-ink transition hover:bg-surface-hover"
        @click="exportLedgerCsv(filteredEntries, store.today)"
      >
        <Download class="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        Export CSV
      </button>
    </div>

    <!-- Responsive Semantic Table -->
    <div
      tabindex="0"
      role="region"
      aria-labelledby="ledger-table-title"
      class="table-wrapper"
    >
      <table class="responsive-table">
        <caption id="ledger-table-title" class="visually-hidden">
          Complete cashflow ledger of salary deposits, bill payments, and daily expenses
        </caption>
        <thead>
          <tr class="text-xs font-semibold uppercase tracking-wide text-muted">
            <th scope="col">Date</th>
            <th scope="col">Item</th>
            <th scope="col">Category</th>
            <th scope="col">Method</th>
            <th scope="col" class="text-right">Amount</th>
            <th scope="col" class="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="filteredEntries.length === 0">
            <td colspan="6" class="py-10 text-center text-sm text-muted">
              No ledger activity matches the selected filters.
            </td>
          </tr>

          <tr v-for="entry in filteredEntries" :key="entry.id">
            <td data-label="Date" class="text-xs font-medium text-muted whitespace-nowrap">
              {{ formatShortDate(entry.date) }}
            </td>

            <th scope="row" class="font-semibold text-ink">
              <div class="flex items-center gap-2.5">
                <CategoryIcon :category="entry.category" size="sm" />
                <div>
                  <span class="block text-sm font-semibold text-ink">{{ entry.title }}</span>
                  <span v-if="entry.subtitle || entry.notes" class="block text-[11px] font-normal text-muted">
                    {{ entry.subtitle }}<span v-if="entry.subtitle && entry.notes"> • </span>{{ entry.notes }}
                  </span>
                </div>
              </div>
            </th>

            <td data-label="Category" class="text-xs text-muted">
              {{ entry.category }}
            </td>

            <td data-label="Method" class="text-xs text-muted">
              {{ entry.paymentMethod || '—' }}
            </td>

            <td
              data-label="Amount"
              :class="[
                'text-right text-sm font-bold tabular-nums',
                entry.amountCents >= 0 ? 'text-success' : 'text-ink',
              ]"
            >
              {{ formatPhp(entry.amountCents, { signed: entry.amountCents >= 0 }) }}
            </td>

            <td data-label="Actions" class="text-right">
              <div class="inline-flex items-center justify-end gap-1">
                <button
                  type="button"
                  title="Edit entry"
                  aria-label="Edit entry"
                  class="rounded-lg p-1.5 text-muted transition hover:bg-surface-hover hover:text-ink"
                  @click="handleEdit(entry)"
                >
                  <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title="Delete entry"
                  aria-label="Delete entry"
                  class="rounded-lg p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger"
                  @click="entryToDelete = entry"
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
      :open="Boolean(entryToDelete)"
      title="Delete Transaction?"
      :message="`Remove '${entryToDelete?.title ?? ''}' (${entryToDelete ? formatPhp(Math.abs(entryToDelete.amountCents)) : ''})?`"
      confirm-label="Delete"
      @update:open="(val) => { if (!val) entryToDelete = null; }"
      @confirm="() => { if (entryToDelete) executeDelete(entryToDelete); }"
    />
  </div>
</template>
