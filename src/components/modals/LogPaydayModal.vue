<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { ForeignCurrency, IncomeEntry } from '@/types/tracker';
import BaseDialog from '@/components/common/BaseDialog.vue';
import {
  FOREIGN_CURRENCIES,
  centsToInputString,
  computeEffectiveFxRate,
  convertForeignToPhpCents,
  formatPhp,
  parseCurrencyInputToCents,
} from '@/domain/money';
import { formatWeekRange, getPayWeekStart } from '@/domain/date';
import { useTrackerStore } from '@/stores/useTrackerStore';

interface Props {
  open: boolean;
  editEntry?: IncomeEntry | null;
  defaultWeekStart?: string;
}

const props = withDefaults(defineProps<Props>(), {
  editEntry: null,
});

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const store = useTrackerStore();

const kind = ref<'salary' | 'extra'>('salary');
const calcMode = ref<'exact_php' | 'fx_calc'>('exact_php');
const title = ref('');
const receivedOn = ref(store.today);
const weekStart = ref(store.selectedWeekStart);
const foreignCurrency = ref<ForeignCurrency>('AUD');
const foreignAmountStr = ref('');
const fxRateStr = ref('');
const feePhpStr = ref('0');
const netPhpStr = ref('');
const paymentMethod = ref('');
const notes = ref('');
const formError = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    formError.value = '';
    const s = store.state.settings;

    if (props.editEntry) {
      const e = props.editEntry;
      kind.value = e.kind;
      calcMode.value = 'exact_php';
      title.value = e.title;
      receivedOn.value = e.receivedOn;
      weekStart.value = e.weekStart;
      foreignCurrency.value = e.foreignCurrency ?? s.sourceCurrency;
      foreignAmountStr.value = e.foreignAmountCents
        ? centsToInputString(e.foreignAmountCents)
        : centsToInputString(s.defaultWeeklyForeignCents);
      fxRateStr.value = String(e.fxRateUsed ?? s.planningFxRate);
      feePhpStr.value = centsToInputString(e.transferFeePhpCents ?? 0);
      netPhpStr.value = centsToInputString(e.netPhpCents, true);
      paymentMethod.value = e.paymentMethod ?? s.paymentMethods[0] ?? '';
      notes.value = e.notes ?? '';
    } else {
      const targetWeek = props.defaultWeekStart ?? store.selectedWeekStart;
      kind.value = 'salary';
      calcMode.value = 'exact_php';
      foreignCurrency.value = s.sourceCurrency;
      title.value = `Weekly Salary (${s.sourceCurrency} → PHP)`;
      weekStart.value = targetWeek;
      receivedOn.value =
        targetWeek === store.forecast.currentWeekStart ? store.today : targetWeek;
      foreignAmountStr.value = centsToInputString(s.defaultWeeklyForeignCents);
      fxRateStr.value = String(s.planningFxRate);
      feePhpStr.value = centsToInputString(s.defaultFeePhpCents);
      const projected = convertForeignToPhpCents(
        s.defaultWeeklyForeignCents,
        s.planningFxRate,
        s.defaultFeePhpCents,
      );
      netPhpStr.value = centsToInputString(projected, true);
      paymentMethod.value = s.paymentMethods[0] ?? '';
      notes.value = '';
    }
  },
);

watch(receivedOn, (val) => {
  if (val && !props.editEntry && !props.defaultWeekStart) {
    weekStart.value = getPayWeekStart(val, store.state.settings.paydayWeekday);
  }
});

watch(kind, (k) => {
  if (!props.editEntry) {
    title.value =
      k === 'salary'
        ? `Weekly Salary (${foreignCurrency.value} → PHP)`
        : 'Extra Income / Bonus';
  }
});

const parsedForeignCents = computed(
  () => parseCurrencyInputToCents(foreignAmountStr.value, { allowZero: true }) ?? 0,
);

const calculatedPhpCents = computed(() => {
  const fx = Number(fxRateStr.value);
  const fee = parseCurrencyInputToCents(feePhpStr.value, { allowZero: true }) ?? 0;
  return convertForeignToPhpCents(parsedForeignCents.value, fx, fee);
});

const effectiveRateDisplay = computed(() => {
  const net =
    calcMode.value === 'fx_calc'
      ? calculatedPhpCents.value
      : (parseCurrencyInputToCents(netPhpStr.value, { allowZero: true }) ?? 0);
  return computeEffectiveFxRate(parsedForeignCents.value, net);
});

function handleSubmit() {
  formError.value = '';
  if (!receivedOn.value) {
    formError.value = 'Please choose the received date.';
    return;
  }

  let finalPhpCents: number | null;
  let usedFxRate: number | undefined;
  let usedForeignCents: number | undefined;
  let usedFeeCents: number | undefined;

  if (kind.value === 'salary' && calcMode.value === 'fx_calc') {
    const fx = Number(fxRateStr.value);
    if (!Number.isFinite(fx) || fx <= 0 || parsedForeignCents.value <= 0) {
      formError.value = 'Enter valid foreign salary and FX rate.';
      return;
    }
    const fee = parseCurrencyInputToCents(feePhpStr.value, { allowZero: true }) ?? 0;
    finalPhpCents = convertForeignToPhpCents(parsedForeignCents.value, fx, fee);
    usedForeignCents = parsedForeignCents.value;
    usedFxRate = fx;
    usedFeeCents = fee;
  } else {
    finalPhpCents = parseCurrencyInputToCents(netPhpStr.value);
    if (finalPhpCents === null) {
      formError.value = 'Enter a valid net PHP amount greater than 0.';
      return;
    }
    if (kind.value === 'salary' && parsedForeignCents.value > 0) {
      usedForeignCents = parsedForeignCents.value;
      usedFxRate = computeEffectiveFxRate(parsedForeignCents.value, finalPhpCents) ?? undefined;
      usedFeeCents = parseCurrencyInputToCents(feePhpStr.value, { allowZero: true }) ?? 0;
    }
  }

  const finalTitle =
    title.value.trim() ||
    (kind.value === 'salary'
      ? `Weekly Salary (${foreignCurrency.value} → PHP)`
      : 'Extra Income');

  const assignedWeek =
    weekStart.value ||
    getPayWeekStart(receivedOn.value, store.state.settings.paydayWeekday);

  if (props.editEntry) {
    store.updateIncome(props.editEntry.id, {
      kind: kind.value,
      weekStart: assignedWeek,
      receivedOn: receivedOn.value,
      title: finalTitle,
      foreignAmountCents: usedForeignCents,
      foreignCurrency: kind.value === 'salary' ? foreignCurrency.value : undefined,
      fxRateUsed: usedFxRate,
      transferFeePhpCents: usedFeeCents,
      netPhpCents: finalPhpCents,
      paymentMethod: paymentMethod.value || undefined,
      notes: notes.value.trim() || undefined,
    });
  } else {
    store.addIncome({
      kind: kind.value,
      weekStart: assignedWeek,
      receivedOn: receivedOn.value,
      title: finalTitle,
      foreignAmountCents: usedForeignCents,
      foreignCurrency: kind.value === 'salary' ? foreignCurrency.value : undefined,
      fxRateUsed: usedFxRate,
      transferFeePhpCents: usedFeeCents,
      netPhpCents: finalPhpCents,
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
    :title="editEntry ? 'Edit Income Entry' : 'Log Weekly Payday / Income'"
    subtitle="Confirm your actual PHP payout or log extra income."
    @update:open="emit('update:open', $event)"
  >
    <form id="payday-form" class="space-y-4" @submit.prevent="handleSubmit">
      <div class="grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface-alt p-1">
        <button
          type="button"
          :class="[
            'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
            kind === 'salary'
              ? 'bg-surface text-ink shadow-xs'
              : 'text-muted hover:text-ink',
          ]"
          @click="kind = 'salary'"
        >
          Weekly Salary ({{ foreignCurrency }} → PHP)
        </button>
        <button
          type="button"
          :class="[
            'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
            kind === 'extra'
              ? 'bg-surface text-ink shadow-xs'
              : 'text-muted hover:text-ink',
          ]"
          @click="kind = 'extra'"
        >
          Extra Income / Bonus
        </button>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label for="inc-title" class="block text-xs font-semibold text-ink">
            Description
          </label>
          <input
            id="inc-title"
            v-model="title"
            type="text"
            required
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label for="inc-date" class="block text-xs font-semibold text-ink">
            Date Received
          </label>
          <input
            id="inc-date"
            v-model="receivedOn"
            type="date"
            required
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label for="inc-method" class="block text-xs font-semibold text-ink">
            Deposited To
          </label>
          <select
            id="inc-method"
            v-model="paymentMethod"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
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

      <div v-if="kind === 'salary'" class="space-y-3 rounded-xl border border-line bg-surface-alt/50 p-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-semibold text-ink">Conversion Entry Mode</span>
          <div class="inline-flex rounded-lg border border-line bg-surface p-0.5 text-[11px]">
            <button
              type="button"
              :class="[
                'rounded-md px-2.5 py-1 font-medium transition',
                calcMode === 'exact_php'
                  ? 'bg-accent-soft text-accent-ink'
                  : 'text-muted hover:text-ink',
              ]"
              @click="calcMode = 'exact_php'"
            >
              Exact PHP Received
            </button>
            <button
              type="button"
              :class="[
                'rounded-md px-2.5 py-1 font-medium transition',
                calcMode === 'fx_calc'
                  ? 'bg-accent-soft text-accent-ink'
                  : 'text-muted hover:text-ink',
              ]"
              @click="calcMode = 'fx_calc'"
            >
              Calculate Foreign × FX
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label for="inc-cur" class="block text-xs font-medium text-muted">
              Source Currency
            </label>
            <select
              id="inc-cur"
              v-model="foreignCurrency"
              class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option v-for="cur in FOREIGN_CURRENCIES" :key="cur" :value="cur">
                {{ cur }}
              </option>
            </select>
          </div>
          <div>
            <label for="inc-foreign" class="block text-xs font-medium text-muted">
              Foreign Amount ({{ foreignCurrency }})
            </label>
            <input
              id="inc-foreign"
              v-model="foreignAmountStr"
              type="text"
              inputmode="decimal"
              class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink tabular-nums"
            />
          </div>

          <template v-if="calcMode === 'fx_calc'">
            <div>
              <label for="inc-fx" class="block text-xs font-medium text-muted">
                FX Rate (1 {{ foreignCurrency }} = ₱)
              </label>
              <input
                id="inc-fx"
                v-model="fxRateStr"
                type="number"
                step="0.0001"
                min="0.01"
                required
                class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink tabular-nums"
              />
            </div>
            <div>
              <label for="inc-fee" class="block text-xs font-medium text-muted">
                Transfer Fee (PHP ₱)
              </label>
              <input
                id="inc-fee"
                v-model="feePhpStr"
                type="text"
                inputmode="decimal"
                class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink tabular-nums"
              />
            </div>
            <div class="sm:col-span-2 rounded-lg bg-success-soft px-3 py-2 text-xs font-semibold text-success-ink tabular-nums">
              Calculated Net Deposit: {{ formatPhp(calculatedPhpCents) }}
            </div>
          </template>

          <template v-else>
            <div class="sm:col-span-2">
              <label for="inc-net-php" class="block text-xs font-semibold text-ink">
                Exact Net PHP Landed in Bank (₱)
              </label>
              <input
                id="inc-net-php"
                v-model="netPhpStr"
                type="text"
                inputmode="decimal"
                autofocus
                required
                class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-base font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
              />
              <p
                v-if="effectiveRateDisplay"
                class="mt-1 text-[11px] font-medium text-accent-ink tabular-nums"
              >
                Effective FX Rate: ₱{{ effectiveRateDisplay.toFixed(2) }} per {{ foreignCurrency }}
              </p>
            </div>
          </template>
        </div>

        <p v-if="weekStart" class="text-[11px] text-muted">
          Applied to Pay Week: <strong class="text-ink">{{ formatWeekRange(weekStart) }}</strong>
        </p>
      </div>

      <div v-else>
        <label for="inc-extra-php" class="block text-xs font-semibold text-ink">
          Amount Received (PHP ₱)
        </label>
        <input
          id="inc-extra-php"
          v-model="netPhpStr"
          type="text"
          inputmode="decimal"
          autofocus
          required
          class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-base font-semibold text-ink tabular-nums focus:border-accent focus:outline-none"
        />
      </div>

      <div>
        <label for="inc-notes" class="block text-xs font-semibold text-ink">
          Notes (Optional)
        </label>
        <input
          id="inc-notes"
          v-model="notes"
          type="text"
          placeholder="e.g. Wise instant transfer, overtime included"
          class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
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
        form="payday-form"
        class="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
      >
        {{ editEntry ? 'Save Changes' : 'Save Deposit' }}
      </button>
    </template>
  </BaseDialog>
</template>
