<script setup lang="ts">
import { ref, watch } from 'vue';
import type { DailyExpense, ExpenseCategory } from '@/types/tracker';
import BaseDialog from '@/components/common/BaseDialog.vue';
import { EXPENSE_CATEGORIES } from '@/domain/categories';
import { centsToInputString, parseCurrencyInputToCents } from '@/domain/money';
import { useTrackerStore } from '@/stores/useTrackerStore';

interface Props {
  open: boolean;
  editExpense?: DailyExpense | null;
  defaultDate?: string;
}

const props = withDefaults(defineProps<Props>(), {
  editExpense: null,
});

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const store = useTrackerStore();

const title = ref('');
const amountStr = ref('');
const occurredOn = ref('');
const category = ref<ExpenseCategory>('Food & Dining');
const paymentMethod = ref('');
const notes = ref('');
const formError = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    formError.value = '';
    const s = store.state.settings;

    if (props.editExpense) {
      title.value = props.editExpense.title;
      amountStr.value = centsToInputString(props.editExpense.amountCents, true);
      occurredOn.value = props.editExpense.occurredOn;
      category.value = props.editExpense.category;
      paymentMethod.value = props.editExpense.paymentMethod ?? '';
      notes.value = props.editExpense.notes ?? '';
    } else {
      title.value = '';
      amountStr.value = '';
      occurredOn.value = props.defaultDate ?? store.today;
      category.value = 'Food & Dining';
      paymentMethod.value = s.paymentMethods[0] ?? '';
      notes.value = '';
    }
  },
);

function handleSubmit() {
  formError.value = '';
  const cleanTitle = title.value.trim();
  if (!cleanTitle) {
    formError.value = 'Enter an expense description.';
    return;
  }

  const cents = parseCurrencyInputToCents(amountStr.value);
  if (cents === null) {
    formError.value = 'Enter an amount greater than 0.';
    return;
  }

  if (!occurredOn.value) {
    formError.value = 'Pick a date.';
    return;
  }

  if (props.editExpense) {
    store.updateExpense(props.editExpense.id, {
      title: cleanTitle,
      amountCents: cents,
      occurredOn: occurredOn.value,
      category: category.value,
      paymentMethod: paymentMethod.value || undefined,
      notes: notes.value.trim() || undefined,
    });
  } else {
    store.addExpense({
      title: cleanTitle,
      amountCents: cents,
      occurredOn: occurredOn.value,
      category: category.value,
      paymentMethod: paymentMethod.value || undefined,
      notes: notes.value.trim() || undefined,
    });
  }

  emit('update:open', false);
}
</script>

<template>
  <BaseDialog
    :open="open"
    :title="editExpense ? 'Edit Expense' : 'Add Everyday Expense'"
    subtitle="Deducts directly from this week's rollover cash and Safe-to-Spend."
    @update:open="emit('update:open', $event)"
  >
    <form id="expense-form" class="space-y-3.5" @submit.prevent="handleSubmit">
      <div>
        <label for="exp-title" class="block text-xs font-semibold text-ink">
          Description
        </label>
        <input
          id="exp-title"
          v-model="title"
          type="text"
          autofocus
          required
          placeholder="e.g. Groceries, Grab, Lunch"
          class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="exp-amount" class="block text-xs font-semibold text-ink">
            Amount (PHP ₱)
          </label>
          <input
            id="exp-amount"
            v-model="amountStr"
            type="text"
            inputmode="decimal"
            required
            placeholder="350.00"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-base font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label for="exp-date" class="block text-xs font-semibold text-ink">
            Date
          </label>
          <input
            id="exp-date"
            v-model="occurredOn"
            type="date"
            required
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </div>

        <div>
          <label for="exp-category" class="block text-xs font-semibold text-ink">
            Category
          </label>
          <select
            id="exp-category"
            v-model="category"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option v-for="cat in EXPENSE_CATEGORIES" :key="cat" :value="cat">
              {{ cat }}
            </option>
          </select>
        </div>

        <div>
          <label for="exp-method" class="block text-xs font-semibold text-ink">
            Payment Method
          </label>
          <select
            id="exp-method"
            v-model="paymentMethod"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">Unspecified</option>
            <option
              v-for="m in store.state.settings.paymentMethods"
              :key="m"
              :value="m"
            >
              {{ m }}
            </option>
          </select>
        </div>
      </div>

      <div>
        <label for="exp-notes" class="block text-xs font-semibold text-ink">
          Notes (Optional)
        </label>
        <input
          id="exp-notes"
          v-model="notes"
          type="text"
          placeholder="Optional details"
          class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
        />
      </div>

      <p v-if="formError" class="rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger-ink">
        {{ formError }}
      </p>
    </form>

    <template #footer>
      <button
        type="button"
        class="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface-alt"
        @click="emit('update:open', false)"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="expense-form"
        class="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
      >
        {{ editExpense ? 'Save Expense' : 'Add Expense' }}
      </button>
    </template>
  </BaseDialog>
</template>
