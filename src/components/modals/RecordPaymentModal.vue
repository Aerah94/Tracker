<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Trash2 } from 'lucide-vue-next';
import type { ResolvedPayableOccurrence } from '@/types/tracker';
import BaseDialog from '@/components/common/BaseDialog.vue';
import StatusPill from '@/components/common/StatusPill.vue';
import {
  centsToInputString,
  formatPhp,
  parseCurrencyInputToCents,
} from '@/domain/money';
import { formatShortDate } from '@/domain/date';
import { useTrackerStore } from '@/stores/useTrackerStore';

interface Props {
  open: boolean;
  occurrence: ResolvedPayableOccurrence | null;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const store = useTrackerStore();

const effectiveAmountStr = ref('');
const updateRuleDefault = ref(false);
const paymentAmountStr = ref('');
const paidOn = ref('');
const paymentMethod = ref('');
const notes = ref('');
const formError = ref('');

// Read live occurrence from forecast/week detail so deleting an older payment updates immediately
const liveOccurrence = computed<ResolvedPayableOccurrence | null>(() => {
  if (!props.occurrence) return null;
  const targetId = props.occurrence.occurrenceId;
  for (const wk of store.forecast.weeks) {
    const found =
      wk.duePayables.find((o) => o.occurrenceId === targetId) ??
      wk.overduePayables.find((o) => o.occurrenceId === targetId);
    if (found) return found;
  }
  return (
    store.selectedWeekDetail.duePayables.find((o) => o.occurrenceId === targetId) ??
    store.selectedWeekDetail.overduePayables.find((o) => o.occurrenceId === targetId) ??
    props.occurrence
  );
});

watch(
  () => [props.open, props.occurrence?.occurrenceId] as const,
  ([isOpen]) => {
    if (!isOpen || !liveOccurrence.value) return;
    formError.value = '';
    const occ = liveOccurrence.value;
    effectiveAmountStr.value = centsToInputString(occ.effectiveAmountCents, true);
    updateRuleDefault.value = false;
    paymentAmountStr.value =
      occ.remainingCents > 0 ? centsToInputString(occ.remainingCents, true) : '';
    paidOn.value = store.today;
    paymentMethod.value =
      occ.paymentMethod ?? store.state.settings.paymentMethods[0] ?? '';
    notes.value = '';
  },
);

const parsedEffectiveCents = computed(
  () =>
    parseCurrencyInputToCents(effectiveAmountStr.value, { allowZero: true }) ??
    liveOccurrence.value?.effectiveAmountCents ??
    0,
);

const liveRemainingAfterEffectiveCents = computed(() => {
  if (!liveOccurrence.value) return 0;
  return Math.max(0, parsedEffectiveCents.value - liveOccurrence.value.paidTotalCents);
});

function setQuickPayment(fraction: number) {
  const target = Math.max(0, Math.round(liveRemainingAfterEffectiveCents.value * fraction));
  paymentAmountStr.value = centsToInputString(target, true);
}

function handleSubmit() {
  formError.value = '';
  const occ = liveOccurrence.value;
  if (!occ) return;

  const effectiveCents = parseCurrencyInputToCents(effectiveAmountStr.value);
  if (effectiveCents === null) {
    formError.value = 'Total bill amount must be greater than 0.';
    return;
  }

  let payCents = 0;
  if (paymentAmountStr.value.trim() !== '') {
    const parsedPay = parseCurrencyInputToCents(paymentAmountStr.value, {
      allowZero: true,
    });
    if (parsedPay === null) {
      formError.value = 'Enter a valid payment amount (or leave blank to only adjust bill total).';
      return;
    }
    payCents = parsedPay;
  }

  if (payCents > 0 && !paidOn.value) {
    formError.value = 'Choose the payment date.';
    return;
  }

  store.recordPayablePayment({
    ruleId: occ.ruleId,
    occurrenceIndex: occ.occurrenceIndex,
    dueDate: occ.dueDate,
    effectiveAmountCents: effectiveCents,
    updateRuleDefault: updateRuleDefault.value,
    paymentAmountCents: payCents,
    paidOn: paidOn.value || store.today,
    paymentMethod: paymentMethod.value || undefined,
    notes: notes.value.trim() || undefined,
  });

  emit('update:open', false);
}

function handleSkipToggle() {
  if (!liveOccurrence.value) return;
  store.toggleSkipOccurrence(
    liveOccurrence.value.ruleId,
    liveOccurrence.value.occurrenceIndex,
    liveOccurrence.value.dueDate,
  );
  emit('update:open', false);
}
</script>

<template>
  <BaseDialog
    :open="open"
    :title="liveOccurrence ? liveOccurrence.title : 'Record Payment'"
    :subtitle="
      liveOccurrence
        ? `Due ${formatShortDate(liveOccurrence.dueDate)}${liveOccurrence.installmentNumber ? ` • Installment ${liveOccurrence.installmentNumber}/${liveOccurrence.totalInstallments}` : ''}`
        : ''
    "
    @update:open="emit('update:open', $event)"
  >
    <div v-if="liveOccurrence" class="space-y-4">
      <div class="grid grid-cols-3 gap-2 rounded-xl border border-line bg-surface-alt/60 p-3 text-center">
        <div>
          <span class="block text-[11px] font-medium text-muted">Cycle Bill</span>
          <span class="text-sm font-bold text-ink tabular-nums">
            {{ formatPhp(parsedEffectiveCents) }}
          </span>
        </div>
        <div>
          <span class="block text-[11px] font-medium text-muted">Paid So Far</span>
          <span class="text-sm font-bold text-success tabular-nums">
            {{ formatPhp(liveOccurrence.paidTotalCents) }}
          </span>
        </div>
        <div>
          <span class="block text-[11px] font-medium text-muted">Remaining</span>
          <span class="text-sm font-bold text-ink tabular-nums">
            {{ formatPhp(liveRemainingAfterEffectiveCents) }}
          </span>
        </div>
      </div>

      <form id="record-payment-form" class="space-y-4" @submit.prevent="handleSubmit">
        <div class="rounded-xl border border-line bg-surface-alt/40 p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <label for="rp-effective" class="text-xs font-semibold text-ink">
              Actual Billed Amount This Cycle (PHP ₱)
            </label>
            <StatusPill :status="liveOccurrence.status" />
          </div>
          <input
            id="rp-effective"
            v-model="effectiveAmountStr"
            type="text"
            inputmode="decimal"
            required
            class="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
          />
          <label class="flex items-center gap-2 text-[11px] text-muted cursor-pointer">
            <input
              v-model="updateRuleDefault"
              type="checkbox"
              class="h-3.5 w-3.5 rounded accent-indigo-600"
            />
            Also update default estimate for future cycles
          </label>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <div class="flex items-center justify-between gap-2">
              <label for="rp-pay-amount" class="text-xs font-semibold text-ink">
                Payment Amount Now (PHP ₱)
              </label>
              <div class="flex gap-1.5">
                <button
                  type="button"
                  class="rounded-lg bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink hover:opacity-85"
                  @click="setQuickPayment(0.5)"
                >
                  50%
                </button>
                <button
                  type="button"
                  class="rounded-lg bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success-ink hover:opacity-85"
                  @click="setQuickPayment(1)"
                >
                  Pay Full Remaining
                </button>
              </div>
            </div>
            <input
              id="rp-pay-amount"
              v-model="paymentAmountStr"
              type="text"
              inputmode="decimal"
              autofocus
              placeholder="0.00"
              class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-base font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label for="rp-date" class="block text-xs font-semibold text-ink">
              Payment Date
            </label>
            <input
              id="rp-date"
              v-model="paidOn"
              type="date"
              class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>

          <div>
            <label for="rp-method" class="block text-xs font-semibold text-ink">
              Paid Using
            </label>
            <select
              id="rp-method"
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

          <div class="sm:col-span-2">
            <label for="rp-notes" class="block text-xs font-semibold text-ink">
              Payment Reference / Notes (Optional)
            </label>
            <input
              id="rp-notes"
              v-model="notes"
              type="text"
              placeholder="e.g. Partial payment, Ref #9012"
              class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>

        <p v-if="formError" class="rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger-ink">
          {{ formError }}
        </p>
      </form>

      <div
        v-if="liveOccurrence.payments.length > 0"
        class="space-y-2 border-t border-line pt-3"
      >
        <h2 class="text-xs font-semibold uppercase tracking-wide text-muted">
          Payments Recorded This Cycle
        </h2>
        <ul class="space-y-1.5">
          <li
            v-for="p in liveOccurrence.payments"
            :key="p.id"
            class="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-alt/50 px-3 py-2 text-xs"
          >
            <div>
              <span class="font-semibold text-ink tabular-nums">{{ formatPhp(p.amountCents) }}</span>
              <span class="mx-1.5 text-muted">•</span>
              <span class="text-muted">{{ formatShortDate(p.paidOn) }}</span>
              <span v-if="p.paymentMethod" class="ml-1.5 rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted">
                {{ p.paymentMethod }}
              </span>
              <span v-if="p.notes" class="block text-[11px] text-muted">{{ p.notes }}</span>
            </div>
            <button
              type="button"
              aria-label="Undo this payment"
              title="Remove payment"
              class="rounded-lg p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger"
              @click="store.deletePayablePayment(liveOccurrence.occurrenceId, p.id)"
            >
              <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>
    </div>

    <template #footer>
      <button
        v-if="liveOccurrence && liveOccurrence.paidTotalCents === 0"
        type="button"
        class="mr-auto rounded-xl border border-line px-3 py-2 text-xs font-medium text-muted transition hover:bg-surface-alt hover:text-ink"
        @click="handleSkipToggle"
      >
        {{ liveOccurrence.skipped ? 'Restore Cycle' : 'Skip This Cycle' }}
      </button>
      <button
        type="button"
        class="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface-alt"
        @click="emit('update:open', false)"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="record-payment-form"
        class="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
      >
        Save Payment
      </button>
    </template>
  </BaseDialog>
</template>
