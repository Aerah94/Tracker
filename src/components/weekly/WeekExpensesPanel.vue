<script setup lang="ts">
import { computed, ref } from 'vue';
import { Pencil, Plus, Trash2 } from 'lucide-vue-next';
import type { DailyExpense, ExpenseCategory } from '@/types/tracker';
import CategoryIcon from '@/components/common/CategoryIcon.vue';
import { EXPENSE_CATEGORIES } from '@/domain/categories';
import { formatShortDate } from '@/domain/date';
import { formatPhp, parseCurrencyInputToCents } from '@/domain/money';
import { useTrackerStore } from '@/stores/useTrackerStore';

const emit = defineEmits<{
  editExpense: [expense: DailyExpense];
}>();

const store = useTrackerStore();

const quickTitle = ref('');
const quickAmountStr = ref('');
const quickCategory = ref<ExpenseCategory>('Food & Dining');
const quickMethod = ref(store.state.settings.paymentMethods[0] ?? '');
const quickError = ref('');

const defaultQuickDate = computed(() => {
  const wk = store.selectedWeekDetail;
  if (store.today >= wk.weekStart && store.today <= wk.weekEnd) {
    return store.today;
  }
  return wk.weekStart;
});

function handleQuickAdd() {
  quickError.value = '';
  const cleanTitle = quickTitle.value.trim();
  const cents = parseCurrencyInputToCents(quickAmountStr.value);
  if (!cleanTitle) {
    quickError.value = 'Enter what you spent on.';
    return;
  }
  if (cents === null) {
    quickError.value = 'Enter a valid PHP amount.';
    return;
  }

  store.addExpense({
    title: cleanTitle,
    amountCents: cents,
    category: quickCategory.value,
    occurredOn: defaultQuickDate.value,
    paymentMethod: quickMethod.value || undefined,
  });

  quickTitle.value = '';
  quickAmountStr.value = '';
}
</script>

<template>
  <section
    aria-label="Everyday expenses this week"
    class="rounded-2xl border border-line bg-surface p-4 shadow-xs"
  >
    <div class="mb-3 flex items-center justify-between gap-2">
      <div>
        <h2 class="text-sm font-semibold text-ink">Everyday Expenses</h2>
        <p class="text-xs text-muted">
          Quick-log food, groceries, rides &amp; daily spending
        </p>
      </div>
      <span class="text-sm font-bold text-ink tabular-nums">
        {{ formatPhp(store.selectedWeekDetail.dailyExpensesCents) }}
      </span>
    </div>

    <form
      class="mb-4 space-y-2 rounded-xl border border-line bg-surface-alt/50 p-3"
      @submit.prevent="handleQuickAdd"
    >
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <input
          v-model="quickTitle"
          type="text"
          placeholder="Item (e.g. Grab, Groceries)"
          aria-label="Expense description"
          class="sm:col-span-7 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
        />
        <input
          v-model="quickAmountStr"
          type="text"
          inputmode="decimal"
          placeholder="₱ Amount"
          aria-label="Expense amount in PHP"
          class="sm:col-span-5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <select
          v-model="quickCategory"
          aria-label="Expense category"
          class="flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink"
        >
          <option v-for="cat in EXPENSE_CATEGORIES" :key="cat" :value="cat">
            {{ cat }}
          </option>
        </select>
        <select
          v-model="quickMethod"
          aria-label="Payment method"
          class="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink"
        >
          <option value="">Method</option>
          <option
            v-for="m in store.state.settings.paymentMethods"
            :key="m"
            :value="m"
          >
            {{ m }}
          </option>
        </select>
        <button
          type="submit"
          class="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
          Add
        </button>
      </div>

      <p v-if="quickError" class="text-[11px] font-medium text-danger">
        {{ quickError }}
      </p>
    </form>

    <div
      v-if="store.selectedWeekDetail.expenses.length === 0"
      class="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted"
    >
      No daily expenses logged for {{ store.selectedWeekDetail.weekLabel }}.
    </div>

    <ul v-else class="space-y-2">
      <li
        v-for="exp in store.selectedWeekDetail.expenses"
        :key="exp.id"
        class="flex items-center justify-between gap-2.5 rounded-xl border border-line bg-surface-alt/30 px-3 py-2"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <CategoryIcon :category="exp.category" size="sm" />
          <div class="min-w-0">
            <p class="truncate text-xs font-semibold text-ink sm:text-sm">
              {{ exp.title }}
            </p>
            <p class="text-[11px] text-muted">
              {{ formatShortDate(exp.occurredOn) }}
              <span v-if="exp.paymentMethod"> • {{ exp.paymentMethod }}</span>
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <span class="text-xs font-bold text-ink tabular-nums sm:text-sm">
            {{ formatPhp(exp.amountCents) }}
          </span>
          <button
            type="button"
            aria-label="Edit expense"
            class="rounded-lg p-1 text-muted transition hover:bg-surface-alt hover:text-ink"
            @click="emit('editExpense', exp)"
          >
            <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Delete expense"
            class="rounded-lg p-1 text-muted transition hover:bg-danger-soft hover:text-danger"
            @click="store.deleteExpense(exp.id)"
          >
            <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>
