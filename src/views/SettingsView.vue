<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  Download,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next';
import type { ForeignCurrency, TrackerState } from '@/types/tracker';
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import {
  FOREIGN_CURRENCIES,
  centsToInputString,
  convertForeignToPhpCents,
  formatPhp,
  parseCurrencyInputToCents,
} from '@/domain/money';
import { weekdayName } from '@/domain/date';
import {
  downloadJsonBackup,
  exportLedgerCsv,
  exportPayablesCsv,
  validateImportedState,
} from '@/services/storage';
import { useTheme, type ThemePreference } from '@/composables/useTheme';
import { useTrackerStore } from '@/stores/useTrackerStore';

const store = useTrackerStore();
const { preference, osDefault, setThemePreference } = useTheme();

// Local editable form state
const sourceCurrency = ref<ForeignCurrency>(store.state.settings.sourceCurrency);
const weeklyForeignStr = ref(centsToInputString(store.state.settings.defaultWeeklyForeignCents));
const planningFxStr = ref(String(store.state.settings.planningFxRate));
const defaultFeeStr = ref(centsToInputString(store.state.settings.defaultFeePhpCents));
const paydayWeekday = ref(store.state.settings.paydayWeekday);

const startingBalanceStr = ref(centsToInputString(store.state.settings.startingBalanceCents, true));
const anchorDate = ref(store.state.settings.balanceAnchorDate);
const lookaheadWeeks = ref(store.state.settings.lookaheadWeeks);
const savingsEnabled = ref(store.state.settings.savingsTargetEnabled);
const weeklySavingsStr = ref(centsToInputString(store.state.settings.weeklySavingsTargetCents));

const newMethodName = ref('');
const settingsError = ref('');

const pendingBackup = ref<TrackerState | null>(null);
const confirmSampleOpen = ref(false);
const confirmResetOpen = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

watch(
  () => store.state.settings,
  (s) => {
    sourceCurrency.value = s.sourceCurrency;
    weeklyForeignStr.value = centsToInputString(s.defaultWeeklyForeignCents);
    planningFxStr.value = String(s.planningFxRate);
    defaultFeeStr.value = centsToInputString(s.defaultFeePhpCents);
    paydayWeekday.value = s.paydayWeekday;
    startingBalanceStr.value = centsToInputString(s.startingBalanceCents, true);
    anchorDate.value = s.balanceAnchorDate;
    lookaheadWeeks.value = s.lookaheadWeeks;
    savingsEnabled.value = s.savingsTargetEnabled;
    weeklySavingsStr.value = centsToInputString(s.weeklySavingsTargetCents);
  },
  { deep: true },
);

const previewWeeklyPhp = computed(() => {
  const f = parseCurrencyInputToCents(weeklyForeignStr.value, { allowZero: true }) ?? 0;
  const fx = Number(planningFxStr.value);
  const fee = parseCurrencyInputToCents(defaultFeeStr.value, { allowZero: true }) ?? 0;
  return convertForeignToPhpCents(f, fx, fee);
});

function saveSettings() {
  settingsError.value = '';
  const foreignCents = parseCurrencyInputToCents(weeklyForeignStr.value, { allowZero: true });
  const fx = Number(planningFxStr.value);
  const feeCents = parseCurrencyInputToCents(defaultFeeStr.value, { allowZero: true });
  const startCents = parseCurrencyInputToCents(startingBalanceStr.value, {
    allowZero: true,
    allowNegative: true,
  });
  const savingsCents = parseCurrencyInputToCents(weeklySavingsStr.value, { allowZero: true });

  if (foreignCents === null || !Number.isFinite(fx) || fx <= 0 || feeCents === null) {
    settingsError.value = 'Check your weekly foreign pay, FX rate, and default fee values.';
    return;
  }
  if (startCents === null || !anchorDate.value) {
    settingsError.value = 'Enter a valid starting balance and anchor date.';
    return;
  }

  store.updateSettings({
    sourceCurrency: sourceCurrency.value,
    defaultWeeklyForeignCents: foreignCents,
    planningFxRate: fx,
    defaultFeePhpCents: feeCents,
    paydayWeekday: paydayWeekday.value,
    startingBalanceCents: startCents,
    balanceAnchorDate: anchorDate.value,
    lookaheadWeeks: Math.max(4, Math.min(12, Math.round(lookaheadWeeks.value))),
    savingsTargetEnabled: savingsEnabled.value,
    weeklySavingsTargetCents: savingsCents ?? 0,
  });

  store.pushToast('Settings saved', 'success');
}

function handleAddMethod() {
  if (!newMethodName.value.trim()) return;
  store.addPaymentMethod(newMethodName.value);
  newMethodName.value = '';
}

function handleFileSelect(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const res = validateImportedState(parsed);
      if (!res.ok) {
        store.pushToast(res.error, 'warning');
      } else {
        pendingBackup.value = res.state;
      }
    } catch {
      store.pushToast('Could not parse JSON backup file.', 'warning');
    } finally {
      input.value = '';
    }
  };
  reader.readAsText(file);
}

const themeOptions: { id: ThemePreference; label: string; icon: unknown }[] = [
  {
    id: 'system',
    label: `System (Currently ${osDefault.value === 'dark' ? 'Dark' : 'Light'})`,
    icon: Monitor,
  },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
];
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <!-- Salary & Cashflow Defaults -->
    <form
      class="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-xs"
      @submit.prevent="saveSettings"
    >
      <div>
        <h2 class="text-base font-bold text-ink">Paycheck, FX &amp; Forecast Settings</h2>
        <p class="text-xs text-muted">
          Defaults used to project upcoming weekly paychecks and calculate Smart Safe-to-Spend.
        </p>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label for="st-currency" class="block text-xs font-semibold text-ink">
            Salary Currency
          </label>
          <select
            id="st-currency"
            v-model="sourceCurrency"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option v-for="c in FOREIGN_CURRENCIES" :key="c" :value="c">{{ c }} → PHP</option>
          </select>
        </div>

        <div>
          <label for="st-foreign" class="block text-xs font-semibold text-ink">
            Default Weekly Pay ({{ sourceCurrency }})
          </label>
          <input
            id="st-foreign"
            v-model="weeklyForeignStr"
            type="text"
            inputmode="decimal"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink tabular-nums"
          />
        </div>

        <div>
          <label for="st-fx" class="block text-xs font-semibold text-ink">
            Planning FX Rate (1 {{ sourceCurrency }} = ₱)
          </label>
          <input
            id="st-fx"
            v-model="planningFxStr"
            type="number"
            step="0.01"
            min="0.01"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink tabular-nums"
          />
        </div>

        <div>
          <label for="st-fee" class="block text-xs font-semibold text-ink">
            Default Transfer Fee (PHP ₱)
          </label>
          <input
            id="st-fee"
            v-model="defaultFeeStr"
            type="text"
            inputmode="decimal"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink tabular-nums"
          />
        </div>

        <div>
          <label for="st-weekday" class="block text-xs font-semibold text-ink">
            Weekly Payday
          </label>
          <select
            id="st-weekday"
            v-model.number="paydayWeekday"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option v-for="d in 7" :key="d" :value="d">
              {{ weekdayName(d) }}
            </option>
          </select>
        </div>

        <div>
          <label for="st-lookahead" class="block text-xs font-semibold text-ink">
            Lookahead Window (Weeks)
          </label>
          <input
            id="st-lookahead"
            v-model.number="lookaheadWeeks"
            type="number"
            min="4"
            max="12"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink tabular-nums"
          />
        </div>

        <div>
          <label for="st-start-bal" class="block text-xs font-semibold text-ink">
            Starting Balance (PHP ₱)
          </label>
          <input
            id="st-start-bal"
            v-model="startingBalanceStr"
            type="text"
            inputmode="decimal"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink tabular-nums"
          />
        </div>

        <div>
          <label for="st-anchor" class="block text-xs font-semibold text-ink">
            Balance Anchor Date
          </label>
          <input
            id="st-anchor"
            v-model="anchorDate"
            type="date"
            class="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </div>

        <div class="rounded-xl border border-line bg-surface-alt/40 p-3">
          <label class="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
            <input
              v-model="savingsEnabled"
              type="checkbox"
              class="h-4 w-4 rounded accent-indigo-600"
            />
            Weekly Savings Target (₱)
          </label>
          <input
            v-model="weeklySavingsStr"
            :disabled="!savingsEnabled"
            type="text"
            inputmode="decimal"
            aria-label="Weekly savings target"
            class="mt-1.5 w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm text-ink disabled:opacity-50"
          />
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p class="text-xs text-muted tabular-nums">
          Projected weekly net pay:
          <strong class="text-ink">{{ formatPhp(previewWeeklyPhp) }}</strong>
        </p>
        <button
          type="submit"
          class="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
        >
          Save Settings
        </button>
      </div>

      <p v-if="settingsError" class="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger-ink">
        {{ settingsError }}
      </p>
    </form>

    <!-- Payment Method Tags -->
    <section class="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-xs">
      <div>
        <h2 class="text-base font-bold text-ink">Payment Method Tags</h2>
        <p class="text-xs text-muted">
          Optional labels (banks, e-wallets, cards) for tracking where you paid or received money.
        </p>
      </div>

      <div class="flex flex-wrap gap-2">
        <span
          v-for="method in store.state.settings.paymentMethods"
          :key="method"
          class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-alt px-3 py-1 text-xs font-medium text-ink"
        >
          {{ method }}
          <button
            type="button"
            :aria-label="`Remove ${method}`"
            class="rounded-full p-0.5 text-muted hover:bg-danger-soft hover:text-danger"
            @click="store.removePaymentMethod(method)"
          >
            <X class="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      </div>

      <form class="flex gap-2" @submit.prevent="handleAddMethod">
        <input
          v-model="newMethodName"
          type="text"
          placeholder="Add tag (e.g. UnionBank, Seabank)"
          aria-label="New payment method tag"
          class="max-w-xs flex-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink"
        />
        <button
          type="submit"
          class="inline-flex items-center gap-1 rounded-xl border border-line bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover"
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
          Add Tag
        </button>
      </form>
    </section>

    <!-- Appearance (3-state selector per Modern Web Guidance) -->
    <section class="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-xs">
      <div>
        <h2 class="text-base font-bold text-ink">Appearance</h2>
        <p class="text-xs text-muted">
          Follow your Windows/browser theme automatically or pin Light/Dark mode.
        </p>
      </div>

      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <button
          v-for="opt in themeOptions"
          :key="opt.id"
          type="button"
          :aria-pressed="preference === opt.id"
          :class="[
            'flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition',
            preference === opt.id
              ? 'border-accent bg-accent-soft text-accent-ink'
              : 'border-line bg-surface-alt/40 text-ink hover:bg-surface-alt',
          ]"
          @click="setThemePreference(opt.id)"
        >
          <component :is="opt.icon" class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{{ opt.label }}</span>
        </button>
      </div>
    </section>

    <!-- Backup, Export & Reset -->
    <section class="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-xs">
      <div>
        <h2 class="text-base font-bold text-ink">Backup, CSV Export &amp; Data</h2>
        <p class="text-xs text-muted">
          Your data stays privately in this browser's local storage. Download periodic JSON backups for safekeeping.
        </p>
      </div>

      <div class="flex flex-wrap gap-2.5">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
          @click="downloadJsonBackup(store.state, store.today)"
        >
          <Download class="h-3.5 w-3.5" aria-hidden="true" />
          Download JSON Backup
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-alt px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-surface-hover"
          @click="fileInputRef?.click()"
        >
          <Upload class="h-3.5 w-3.5" aria-hidden="true" />
          Restore JSON Backup
        </button>
        <input
          ref="fileInputRef"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleFileSelect"
        />

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-surface-alt"
          @click="exportPayablesCsv(store.state.payableRules, store.state.payableOverrides, store.today)"
        >
          <Download class="h-3.5 w-3.5 text-muted" aria-hidden="true" />
          Export Payables CSV
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-surface-alt"
          @click="exportLedgerCsv(store.ledgerEntries, store.today)"
        >
          <Download class="h-3.5 w-3.5 text-muted" aria-hidden="true" />
          Export Ledger CSV
        </button>
      </div>

      <div class="flex flex-wrap gap-2.5 border-t border-line pt-4">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-surface-alt"
          @click="confirmSampleOpen = true"
        >
          <Sparkles class="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Load Sample Dataset
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-danger/40 bg-danger-soft/40 px-3.5 py-2 text-xs font-semibold text-danger-ink transition hover:bg-danger-soft"
          @click="confirmResetOpen = true"
        >
          <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
          Reset All Data
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-line px-3.5 py-2 text-xs font-medium text-muted transition hover:bg-surface-alt hover:text-ink"
          @click="store.updateSettings({ onboardingCompleted: false })"
        >
          <RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
          Re-open Setup Wizard
        </button>
      </div>
    </section>

    <ConfirmDialog
      :open="Boolean(pendingBackup)"
      title="Restore JSON Backup?"
      :message="
        pendingBackup
          ? `Replace current workspace with backup containing ${pendingBackup.incomes.length} income entries, ${pendingBackup.payableRules.length} payable rules, and ${pendingBackup.expenses.length} expenses?`
          : ''
      "
      confirm-label="Restore Backup"
      tone="warning"
      @update:open="(val) => { if (!val) pendingBackup = null; }"
      @confirm="() => { if (pendingBackup) store.importBackup(pendingBackup); }"
    />

    <ConfirmDialog
      :open="confirmSampleOpen"
      title="Load Sample Data?"
      message="This will replace your current tracker data with the realistic AUD → PHP weekly sample dataset."
      confirm-label="Load Sample"
      tone="accent"
      @update:open="confirmSampleOpen = $event"
      @confirm="store.loadSampleData()"
    />

    <ConfirmDialog
      :open="confirmResetOpen"
      title="Reset All Tracker Data?"
      message="This permanently clears all paychecks, payables, and expenses from local storage unless you downloaded a JSON backup."
      confirm-label="Reset Everything"
      tone="danger"
      @update:open="confirmResetOpen = $event"
      @confirm="store.resetAllData(false)"
    />
  </div>
</template>
