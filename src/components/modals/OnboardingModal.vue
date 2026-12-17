<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Sparkles, Wallet } from 'lucide-vue-next';
import type { ForeignCurrency } from '@/types/tracker';
import BaseDialog from '@/components/common/BaseDialog.vue';
import {
  FOREIGN_CURRENCIES,
  centsToInputString,
  convertForeignToPhpCents,
  formatPhp,
  parseCurrencyInputToCents,
} from '@/domain/money';
import { formatWeekRange, getPayWeekStart, weekdayName } from '@/domain/date';
import { useTrackerStore } from '@/stores/useTrackerStore';

const store = useTrackerStore();

const open = computed(() => !store.state.settings.onboardingCompleted);

const startingCashStr = ref('0');
const paydayWeekday = ref(1);
const sourceCurrency = ref<ForeignCurrency>('AUD');
const weeklyForeignStr = ref('850');
const planningFxStr = ref('38.00');
const savingsEnabled = ref(false);
const weeklySavingsStr = ref('3000');
const alreadyPaidThisWeek = ref(false);
const formError = ref('');

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      const s = store.state.settings;
      startingCashStr.value = centsToInputString(s.startingBalanceCents);
      paydayWeekday.value = s.paydayWeekday;
      sourceCurrency.value = s.sourceCurrency;
      weeklyForeignStr.value = centsToInputString(s.defaultWeeklyForeignCents);
      planningFxStr.value = String(s.planningFxRate);
      savingsEnabled.value = s.savingsTargetEnabled;
      weeklySavingsStr.value = centsToInputString(s.weeklySavingsTargetCents);
      alreadyPaidThisWeek.value = false;
      formError.value = '';
    }
  },
  { immediate: true },
);

const thisWeekStart = computed(() =>
  getPayWeekStart(store.today, paydayWeekday.value),
);

const estimatedWeeklyPhpCents = computed(() => {
  const f = parseCurrencyInputToCents(weeklyForeignStr.value, { allowZero: true }) ?? 0;
  const fx = Number(planningFxStr.value);
  if (!Number.isFinite(fx) || fx <= 0) return 0;
  return convertForeignToPhpCents(f, fx, 0);
});

function handleStartFresh() {
  formError.value = '';
  const startCents = parseCurrencyInputToCents(startingCashStr.value, {
    allowZero: true,
    allowNegative: true,
  });
  if (startCents === null) {
    formError.value = 'Enter a valid starting cash amount (0 or higher).';
    return;
  }

  const foreignCents = parseCurrencyInputToCents(weeklyForeignStr.value, {
    allowZero: true,
  });
  if (foreignCents === null) {
    formError.value = 'Enter a valid weekly foreign pay amount.';
    return;
  }

  const fx = Number(planningFxStr.value);
  if (!Number.isFinite(fx) || fx <= 0) {
    formError.value = 'Planning FX rate must be greater than 0.';
    return;
  }

  const savingsCents =
    parseCurrencyInputToCents(weeklySavingsStr.value, { allowZero: true }) ?? 0;

  store.completeOnboarding({
    startingBalanceCents: startCents,
    balanceAnchorDate: store.today,
    paydayWeekday: paydayWeekday.value,
    sourceCurrency: sourceCurrency.value,
    defaultWeeklyForeignCents: foreignCents,
    planningFxRate: fx,
    defaultFeePhpCents: 0,
    savingsTargetEnabled: savingsEnabled.value,
    weeklySavingsTargetCents: savingsCents,
    alreadyReceivedThisWeek: alreadyPaidThisWeek.value,
    thisWeekNetPhpCents: estimatedWeeklyPhpCents.value,
  });
}

function handleLoadSample() {
  store.loadSampleData();
}
</script>

<template>
  <BaseDialog
    :open="open"
    :close-on-backdrop="false"
    wide
    title="Welcome to WeeklyPayTracker"
    subtitle="Set up your weekly foreign-to-PHP paycheck cycle or explore with sample data."
  >
    <form id="onboarding-form" class="space-y-4" @submit.prevent="handleStartFresh">
      <div class="rounded-xl border border-accent/25 bg-accent-soft/60 p-3.5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="text-xs sm:text-sm">
            <p class="font-semibold text-accent-ink">Want to explore first?</p>
            <p class="text-muted">
              Load realistic AUD → PHP weekly paychecks, bills, installments, and daily expenses.
            </p>
          </div>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            @click="handleLoadSample"
          >
            <Sparkles class="h-3.5 w-3.5" aria-hidden="true" />
            Load Sample Data
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label for="ob-starting-cash" class="block text-xs font-semibold text-ink">
            Cash on Hand Right Now (PHP ₱)
          </label>
          <input
            id="ob-starting-cash"
            v-model="startingCashStr"
            type="text"
            inputmode="decimal"
            autofocus
            required
            placeholder="e.g. 15000"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
          <p class="mt-1 text-[11px] text-muted">
            Combined cash across your bank, GCash, Maya, and wallet today.
          </p>
        </div>

        <div>
          <label for="ob-weekday" class="block text-xs font-semibold text-ink">
            Weekly Payday
          </label>
          <select
            id="ob-weekday"
            v-model.number="paydayWeekday"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          >
            <option v-for="d in 7" :key="d" :value="d">
              {{ weekdayName(d) }} (Pay week: {{ weekdayName(d).slice(0, 3) }} → {{ weekdayName(d === 1 ? 7 : d - 1).slice(0, 3) }})
            </option>
          </select>
          <p class="mt-1 text-[11px] text-muted">
            Current pay week: {{ formatWeekRange(thisWeekStart) }}
          </p>
        </div>

        <div>
          <label for="ob-currency" class="block text-xs font-semibold text-ink">
            Salary Currency
          </label>
          <select
            id="ob-currency"
            v-model="sourceCurrency"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          >
            <option v-for="cur in FOREIGN_CURRENCIES" :key="cur" :value="cur">
              {{ cur }} → PHP (₱)
            </option>
          </select>
        </div>

        <div>
          <label for="ob-foreign-pay" class="block text-xs font-semibold text-ink">
            Typical Weekly Take-Home ({{ sourceCurrency }})
          </label>
          <input
            id="ob-foreign-pay"
            v-model="weeklyForeignStr"
            type="text"
            inputmode="decimal"
            required
            placeholder="850"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label for="ob-fx" class="block text-xs font-semibold text-ink">
            Planning FX Rate (1 {{ sourceCurrency }} = ₱)
          </label>
          <input
            id="ob-fx"
            v-model="planningFxStr"
            type="number"
            step="0.01"
            min="0.01"
            required
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
          <p class="mt-1 text-[11px] font-medium text-accent-ink tabular-nums">
            Forecast weekly pay: ≈ {{ formatPhp(estimatedWeeklyPhpCents) }}
          </p>
        </div>

        <div class="flex flex-col justify-between rounded-xl border border-line bg-surface-alt/50 p-3">
          <label class="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
            <input
              v-model="savingsEnabled"
              type="checkbox"
              class="h-4 w-4 rounded accent-indigo-600"
            />
            Reserve Weekly Savings Goal
          </label>
          <input
            v-model="weeklySavingsStr"
            :disabled="!savingsEnabled"
            type="text"
            inputmode="decimal"
            placeholder="3000"
            aria-label="Weekly savings target in PHP"
            class="mt-2 w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm text-ink disabled:opacity-50"
          />
        </div>
      </div>

      <label class="flex items-start gap-2.5 rounded-xl border border-line bg-surface-alt/40 p-3 text-xs cursor-pointer">
        <input
          v-model="alreadyPaidThisWeek"
          type="checkbox"
          class="mt-0.5 h-4 w-4 rounded accent-indigo-600"
        />
        <span>
          <span class="font-semibold text-ink">
            I already received this week's salary ({{ formatWeekRange(thisWeekStart) }})
          </span>
          <span class="block text-muted">
            Check this if your "Cash on Hand Right Now" above already includes this week's paycheck so it isn't projected twice.
          </span>
        </span>
      </label>

      <p v-if="formError" class="rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger-ink">
        {{ formError }}
      </p>
    </form>

    <template #footer>
      <button
        type="submit"
        form="onboarding-form"
        class="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
      >
        <Wallet class="h-4 w-4" aria-hidden="true" />
        Start Tracking
      </button>
    </template>
  </BaseDialog>
</template>
