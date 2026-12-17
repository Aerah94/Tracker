<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type {
  ExpenseCategory,
  PayableFrequency,
  PayableRule,
} from '@/types/tracker';
import BaseDialog from '@/components/common/BaseDialog.vue';
import { EXPENSE_CATEGORIES } from '@/domain/categories';
import { FREQUENCY_LABELS } from '@/domain/recurrence';
import { centsToInputString, parseCurrencyInputToCents } from '@/domain/money';
import { useTrackerStore } from '@/stores/useTrackerStore';

interface Props {
  open: boolean;
  editRule?: PayableRule | null;
  defaultStartDate?: string;
}

const props = withDefaults(defineProps<Props>(), {
  editRule: null,
});

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const store = useTrackerStore();

const title = ref('');
const category = ref<ExpenseCategory>('Utilities');
const amountStr = ref('');
const isVariableAmount = ref(false);
const frequency = ref<PayableFrequency>('monthly');
const startDate = ref('');
const semiMonthlySecondDay = ref(30);
const hasInstallments = ref(false);
const totalInstallmentsStr = ref('12');
const paidOffsetStr = ref('0');
const paymentMethod = ref('');
const autopay = ref(false);
const notes = ref('');
const formError = ref('');

const FREQUENCIES: PayableFrequency[] = [
  'monthly',
  'semi-monthly',
  'weekly',
  'bi-weekly',
  'quarterly',
  'yearly',
  'one-off',
];

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    formError.value = '';
    const s = store.state.settings;

    if (props.editRule) {
      const r = props.editRule;
      title.value = r.title;
      category.value = r.category;
      amountStr.value = centsToInputString(r.defaultAmountCents);
      isVariableAmount.value = r.isVariableAmount;
      frequency.value = r.frequency;
      startDate.value = r.startDate;
      semiMonthlySecondDay.value = r.semiMonthlySecondDay ?? 30;
      hasInstallments.value = Boolean(r.totalInstallments && r.totalInstallments > 0);
      totalInstallmentsStr.value = String(r.totalInstallments ?? 12);
      paidOffsetStr.value = String(r.paidInstallmentsOffset ?? 0);
      paymentMethod.value = r.paymentMethod ?? '';
      autopay.value = Boolean(r.autopay);
      notes.value = r.notes ?? '';
    } else {
      title.value = '';
      category.value = 'Utilities';
      amountStr.value = '';
      isVariableAmount.value = false;
      frequency.value = 'monthly';
      startDate.value = props.defaultStartDate ?? store.today;
      semiMonthlySecondDay.value = 30;
      hasInstallments.value = false;
      totalInstallmentsStr.value = '12';
      paidOffsetStr.value = '0';
      paymentMethod.value = s.paymentMethods[0] ?? '';
      autopay.value = false;
      notes.value = '';
    }
  },
);

const installmentPreview = computed(() => {
  if (!hasInstallments.value || frequency.value === 'one-off') return '';
  const total = Math.max(1, Number(totalInstallmentsStr.value) || 0);
  const offset = Math.max(0, Number(paidOffsetStr.value) || 0);
  if (offset >= total) return 'All installments already paid.';
  return `First tracked due date will be installment #${offset + 1} of ${total}.`;
});

function handleSubmit() {
  formError.value = '';
  const cleanTitle = title.value.trim();
  if (!cleanTitle) {
    formError.value = 'Enter a payable name.';
    return;
  }

  const amountCents = parseCurrencyInputToCents(amountStr.value);
  if (amountCents === null) {
    formError.value = 'Enter a valid amount greater than 0.';
    return;
  }

  if (!startDate.value) {
    formError.value = 'Select the due date.';
    return;
  }

  let totalInstallments: number | undefined;
  let paidInstallmentsOffset: number | undefined;
  if (hasInstallments.value && frequency.value !== 'one-off') {
    const t = Math.round(Number(totalInstallmentsStr.value));
    const o = Math.round(Number(paidOffsetStr.value) || 0);
    if (!Number.isFinite(t) || t < 1) {
      formError.value = 'Total installments must be at least 1.';
      return;
    }
    if (!Number.isFinite(o) || o < 0 || o >= t) {
      formError.value = 'Already-paid installments must be between 0 and total - 1.';
      return;
    }
    totalInstallments = t;
    paidInstallmentsOffset = o;
  }

  const payload = {
    title: cleanTitle,
    category: category.value,
    defaultAmountCents: amountCents,
    isVariableAmount: isVariableAmount.value,
    frequency: frequency.value,
    startDate: startDate.value,
    semiMonthlySecondDay:
      frequency.value === 'semi-monthly'
        ? Math.max(1, Math.min(31, Number(semiMonthlySecondDay.value) || 30))
        : undefined,
    totalInstallments,
    paidInstallmentsOffset,
    paymentMethod: paymentMethod.value || undefined,
    autopay: autopay.value,
    notes: notes.value.trim() || undefined,
  };

  if (props.editRule) {
    store.updatePayableRule(props.editRule.id, payload);
  } else {
    store.addPayableRule(payload);
  }

  emit('update:open', false);
}
</script>

<template>
  <BaseDialog
    :open="open"
    :title="editRule ? 'Edit Payable' : 'New Payable / Bill'"
    subtitle="Bills automatically land in their Mon–Sun due-date week."
    @update:open="emit('update:open', $event)"
  >
    <form id="payable-rule-form" class="space-y-4" @submit.prevent="handleSubmit">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label for="pr-title" class="block text-xs font-semibold text-ink">
            Bill / Payable Name
          </label>
          <input
            id="pr-title"
            v-model="title"
            type="text"
            autofocus
            required
            placeholder="e.g. Rent, Meralco, BDO Card, SPayLater"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label for="pr-amount" class="block text-xs font-semibold text-ink">
            {{ isVariableAmount ? 'Estimated Amount (PHP ₱)' : 'Amount (PHP ₱)' }}
          </label>
          <input
            id="pr-amount"
            v-model="amountStr"
            type="text"
            inputmode="decimal"
            required
            placeholder="1500.00"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label for="pr-category" class="block text-xs font-semibold text-ink">
            Category
          </label>
          <select
            id="pr-category"
            v-model="category"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option v-for="cat in EXPENSE_CATEGORIES" :key="cat" :value="cat">
              {{ cat }}
            </option>
          </select>
        </div>

        <div>
          <label for="pr-freq" class="block text-xs font-semibold text-ink">
            Schedule / Frequency
          </label>
          <select
            id="pr-freq"
            v-model="frequency"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option v-for="f in FREQUENCIES" :key="f" :value="f">
              {{ FREQUENCY_LABELS[f] }}
            </option>
          </select>
        </div>

        <div>
          <label for="pr-start" class="block text-xs font-semibold text-ink">
            {{ frequency === 'one-off' ? 'Due Date' : 'First / Next Due Date' }}
          </label>
          <input
            id="pr-start"
            v-model="startDate"
            type="date"
            required
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </div>

        <div v-if="frequency === 'semi-monthly'" class="sm:col-span-2">
          <label for="pr-semi-day" class="block text-xs font-semibold text-ink">
            Second Monthly Day (e.g. 30 for 15th &amp; 30th)
          </label>
          <input
            id="pr-semi-day"
            v-model.number="semiMonthlySecondDay"
            type="number"
            min="1"
            max="31"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
          <p class="mt-1 text-[11px] text-muted">
            Day 30/31 automatically clamps to Feb 28 (or Feb 29 in leap years).
          </p>
        </div>

        <div>
          <label for="pr-method" class="block text-xs font-semibold text-ink">
            Preferred Payment Method
          </label>
          <select
            id="pr-method"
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

        <div class="flex flex-col justify-end gap-2 pb-1">
          <label class="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input
              v-model="isVariableAmount"
              type="checkbox"
              class="h-4 w-4 rounded accent-indigo-600"
            />
            Variable / Estimated bill (confirm exact ₱ on pay)
          </label>
          <label class="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input
              v-model="autopay"
              type="checkbox"
              class="h-4 w-4 rounded accent-indigo-600"
            />
            Auto-debit / Autopay reminder
          </label>
        </div>
      </div>

      <div
        v-if="frequency !== 'one-off'"
        class="rounded-xl border border-line bg-surface-alt/50 p-3.5 space-y-2.5"
      >
        <label class="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
          <input
            v-model="hasInstallments"
            type="checkbox"
            class="h-4 w-4 rounded accent-indigo-600"
          />
          Fixed-term Installment Plan (e.g. 4/12 months)
        </label>

        <div v-if="hasInstallments" class="grid grid-cols-2 gap-3 pt-1">
          <div>
            <label for="pr-total-inst" class="block text-xs font-medium text-muted">
              Total Installments
            </label>
            <input
              id="pr-total-inst"
              v-model="totalInstallmentsStr"
              type="number"
              min="1"
              max="240"
              class="mt-1 w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm text-ink"
            />
          </div>
          <div>
            <label for="pr-paid-offset" class="block text-xs font-medium text-muted">
              Already Paid Before Tracker
            </label>
            <input
              id="pr-paid-offset"
              v-model="paidOffsetStr"
              type="number"
              min="0"
              class="mt-1 w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm text-ink"
            />
          </div>
          <p class="col-span-2 text-[11px] font-medium text-accent-ink">
            {{ installmentPreview }}
          </p>
        </div>
      </div>

      <div>
        <label for="pr-notes" class="block text-xs font-semibold text-ink">
          Notes / Account Number (Optional)
        </label>
        <input
          id="pr-notes"
          v-model="notes"
          type="text"
          placeholder="e.g. Account #12345 or billing notes"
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
        form="payable-rule-form"
        class="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
      >
        {{ editRule ? 'Save Payable' : 'Add Payable' }}
      </button>
    </template>
  </BaseDialog>
</template>
