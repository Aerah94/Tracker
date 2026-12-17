<script setup lang="ts">
import { computed } from 'vue';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Pencil,
  ShieldCheck,
  Wallet,
} from 'lucide-vue-next';
import type {
  DailyExpense,
  IncomeEntry,
  ResolvedPayableOccurrence,
} from '@/types/tracker';
import ForecastStrip from '@/components/weekly/ForecastStrip.vue';
import WeekPayablesList from '@/components/weekly/WeekPayablesList.vue';
import WeekWaterfallCard from '@/components/weekly/WeekWaterfallCard.vue';
import WeekExpensesPanel from '@/components/weekly/WeekExpensesPanel.vue';
import { formatForeign, formatPhp } from '@/domain/money';
import { useTrackerStore } from '@/stores/useTrackerStore';

const emit = defineEmits<{
  openPayday: [opts?: { weekStart?: string; editEntry?: IncomeEntry | null }];
  openAddPayable: [defaultDate?: string];
  openPaymentModal: [occurrence: ResolvedPayableOccurrence];
  openEditExpense: [expense: DailyExpense];
}>();

const store = useTrackerStore();
const wk = computed(() => store.selectedWeekDetail);
const fc = computed(() => store.forecast);

const billsProgressPct = computed(() => {
  const total = wk.value.totalPayablesDueCents;
  if (total <= 0) return 100;
  const remaining = wk.value.dueUnpaidCents + wk.value.overdueUnpaidCents;
  const covered = Math.max(0, total - remaining);
  return Math.min(100, Math.round((covered / total) * 100));
});

const remainingBillsCents = computed(
  () => wk.value.dueUnpaidCents + wk.value.overdueUnpaidCents,
);
</script>

<template>
  <div class="space-y-5">
    <!-- Cashflow Shortfall / Overdue Alert Banner -->
    <div
      v-if="fc.shortfallCents > 0 || fc.overdueCount > 0"
      role="status"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-warning-soft/60 px-4 py-3 text-xs sm:text-sm"
    >
      <div class="flex items-start gap-2.5">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        <div class="space-y-0.5">
          <p v-if="fc.shortfallCents > 0" class="font-semibold text-warning-ink">
            Projected shortfall of {{ formatPhp(fc.shortfallCents) }} during {{ fc.tightestWeek.weekLabel }}
            <span v-if="fc.topTightestBills.length > 0" class="font-normal">
              (driven by {{ fc.topTightestBills.map((b) => b.title).join(', ') }}).
            </span>
          </p>
          <p v-if="fc.overdueCount > 0" class="font-medium text-danger-ink">
            You have {{ fc.overdueCount }} overdue payable{{ fc.overdueCount > 1 ? 's' : '' }}
            totaling {{ formatPhp(fc.overdueTotalCents) }}.
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button
          v-if="fc.overdueCount > 0 && !store.isViewingCurrentWeek"
          type="button"
          class="rounded-xl border border-danger/30 bg-surface px-3 py-1.5 text-xs font-semibold text-danger-ink transition hover:bg-danger-soft"
          @click="store.resetToCurrentWeek()"
        >
          Review Overdue
        </button>
        <button
          v-if="fc.shortfallCents > 0"
          type="button"
          class="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
          @click="store.selectWeek(fc.tightestWeek.weekStart)"
        >
          Jump to Tightest Week
          <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Top 4 KPI Cards -->
    <section
      aria-label="Key weekly cashflow metrics"
      class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
    >
      <!-- Safe to Spend -->
      <article
        :class="[
          'rounded-2xl border p-4 shadow-xs',
          fc.shortfallCents > 0
            ? 'border-danger/40 bg-danger-soft/25'
            : fc.reservedForUpcomingCents > 0
              ? 'border-accent/35 bg-accent-soft/25'
              : 'border-success/35 bg-success-soft/25',
        ]"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wide text-muted">
            Safe to Spend
          </span>
          <ShieldCheck
            :class="[
              'h-4 w-4',
              fc.shortfallCents > 0 ? 'text-danger' : 'text-success',
            ]"
            aria-hidden="true"
          />
        </div>
        <p class="mt-1.5 text-2xl font-bold tracking-tight text-ink tabular-nums">
          {{ formatPhp(fc.safeToSpendCents) }}
        </p>
        <p v-if="fc.shortfallCents > 0" class="mt-1 text-xs font-medium text-danger-ink">
          Needs {{ formatPhp(fc.shortfallCents) }} more to cover {{ fc.tightestWeek.weekLabel }}.
        </p>
        <p
          v-else-if="fc.reservedForUpcomingCents > 0"
          class="mt-1 text-xs font-medium text-accent-ink tabular-nums"
        >
          {{ formatPhp(fc.reservedForUpcomingCents) }} reserved for {{ fc.tightestWeek.weekLabel }}.
        </p>
        <p v-else class="mt-1 text-xs text-muted">
          Protected across all {{ store.state.settings.lookaheadWeeks }} upcoming weeks.
        </p>
      </article>

      <!-- Cash on Hand -->
      <article class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wide text-muted">
            Cash on Hand (Today)
          </span>
          <Wallet class="h-4 w-4 text-accent" aria-hidden="true" />
        </div>
        <p
          :class="[
            'mt-1.5 text-2xl font-bold tracking-tight tabular-nums',
            fc.actualCashOnHandCents < 0 ? 'text-danger' : 'text-ink',
          ]"
        >
          {{ formatPhp(fc.actualCashOnHandCents) }}
        </p>
        <p class="mt-1 text-xs text-muted tabular-nums">
          {{ wk.weekLabel }} starts at {{ formatPhp(wk.openingBalanceCents) }}
        </p>
      </article>

      <!-- Salary This / Selected Week -->
      <article class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wide text-muted">
            Payday ({{ wk.weekLabel }})
          </span>
          <span
            v-if="wk.hasLoggedSalary"
            class="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success-ink"
          >
            Confirmed
          </span>
          <span
            v-else
            class="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-ink"
          >
            Projected
          </span>
        </div>

        <template v-if="wk.hasLoggedSalary && wk.salaryEntries.length > 0">
          <div class="mt-1.5 flex items-baseline justify-between gap-2">
            <p class="text-2xl font-bold tracking-tight text-ink tabular-nums">
              {{ formatPhp(wk.salaryEntries.reduce((s, e) => s + e.netPhpCents, 0)) }}
            </p>
            <button
              type="button"
              aria-label="Edit confirmed payday"
              class="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] font-medium text-muted hover:bg-surface-alt hover:text-ink"
              @click="emit('openPayday', { editEntry: wk.salaryEntries[0] })"
            >
              <Pencil class="h-3 w-3" aria-hidden="true" />
              Edit
            </button>
          </div>
          <p class="mt-1 text-xs text-muted tabular-nums">
            <template v-if="wk.salaryEntries[0].foreignAmountCents && wk.salaryEntries[0].foreignCurrency">
              {{ formatForeign(wk.salaryEntries[0].foreignAmountCents, wk.salaryEntries[0].foreignCurrency) }}
              <span v-if="wk.salaryEntries[0].fxRateUsed">
                @ ₱{{ wk.salaryEntries[0].fxRateUsed.toFixed(2) }}
              </span>
            </template>
            <template v-else>
              Deposited {{ wk.salaryEntries[0].receivedOn }}
            </template>
          </p>
        </template>

        <template v-else>
          <div class="mt-1.5 flex items-baseline justify-between gap-2">
            <p class="text-2xl font-bold tracking-tight text-ink tabular-nums">
              ~{{ formatPhp(wk.projectedSalaryCents) }}
            </p>
            <button
              type="button"
              class="rounded-xl bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-700"
              @click="emit('openPayday', { weekStart: wk.weekStart })"
            >
              Confirm Payday
            </button>
          </div>
          <p class="mt-1 text-xs text-muted tabular-nums">
            Est. {{ formatForeign(store.state.settings.defaultWeeklyForeignCents, store.state.settings.sourceCurrency) }}
            @ ₱{{ store.state.settings.planningFxRate.toFixed(2) }}
          </p>
        </template>
      </article>

      <!-- Payables Progress -->
      <article class="rounded-2xl border border-line bg-surface p-4 shadow-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wide text-muted">
            Bills Remaining
          </span>
          <CheckCircle2 class="h-4 w-4 text-accent" aria-hidden="true" />
        </div>
        <p class="mt-1.5 text-2xl font-bold tracking-tight text-ink tabular-nums">
          {{ formatPhp(remainingBillsCents) }}
        </p>
        <div class="mt-2 space-y-1">
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-surface-alt">
            <div
              class="h-full rounded-full bg-emerald-500 transition-all"
              :style="{ width: `${billsProgressPct}%` }"
            />
          </div>
          <p class="flex justify-between text-[11px] text-muted tabular-nums">
            <span>{{ billsProgressPct }}% covered</span>
            <span>Total due {{ formatPhp(wk.totalPayablesDueCents) }}</span>
          </p>
        </div>
      </article>
    </section>

    <!-- 8-Week Forecast Strip -->
    <ForecastStrip />

    <!-- Main 12-Col Workspace -->
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div class="lg:col-span-7">
        <WeekPayablesList
          @add-payable="emit('openAddPayable', wk.weekStart)"
          @open-payment-modal="emit('openPaymentModal', $event)"
        />
      </div>

      <div class="space-y-5 lg:col-span-5">
        <WeekWaterfallCard />
        <WeekExpensesPanel @edit-expense="emit('openEditExpense', $event)" />
      </div>
    </div>
  </div>
</template>
