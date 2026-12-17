<script setup lang="ts">
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-vue-next';
import { addDays } from '@/domain/date';
import { formatPhp } from '@/domain/money';
import { useTrackerStore } from '@/stores/useTrackerStore';

const store = useTrackerStore();

function shiftSelectedWeek(deltaWeeks: number) {
  store.selectWeek(addDays(store.selectedWeekStart, deltaWeeks * 7));
}

function weekBadge(idx: number): string {
  if (idx === 0) return 'This Week';
  if (idx === 1) return 'Next Week';
  return `+${idx}w`;
}
</script>

<template>
  <section
    aria-label="8-week cashflow forecast"
    class="rounded-2xl border border-line bg-surface p-4 shadow-xs"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-sm font-semibold text-ink">
          {{ store.state.settings.lookaheadWeeks }}-Week Cashflow Forecast
        </h2>
        <p class="text-xs text-muted">
          Click any pay week to inspect bills due and projected cash rollover.
        </p>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          v-if="!store.isViewingCurrentWeek"
          type="button"
          class="inline-flex items-center gap-1 rounded-xl bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent-ink transition hover:opacity-85"
          @click="store.resetToCurrentWeek()"
        >
          <RotateCcw class="h-3 w-3" aria-hidden="true" />
          Back to This Week
        </button>
        <button
          type="button"
          aria-label="Previous pay week"
          class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:bg-surface-alt hover:text-ink"
          @click="shiftSelectedWeek(-1)"
        >
          <ChevronLeft class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Next pay week"
          class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:bg-surface-alt hover:text-ink"
          @click="shiftSelectedWeek(1)"
        >
          <ChevronRight class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
      <button
        v-for="wk in store.forecast.weeks"
        :key="wk.weekStart"
        type="button"
        :aria-pressed="store.selectedWeekStart === wk.weekStart"
        :class="[
          'group flex flex-col justify-between rounded-xl border p-2.5 text-left transition',
          store.selectedWeekStart === wk.weekStart
            ? 'border-accent bg-accent-soft/50 ring-2 ring-accent/30'
            : wk.hasShortfall
              ? 'border-danger/50 bg-danger-soft/35 hover:border-danger'
              : 'border-line bg-surface-alt/40 hover:border-line-strong hover:bg-surface-alt',
        ]"
        @click="store.selectWeek(wk.weekStart)"
      >
        <div>
          <div class="flex items-center justify-between gap-1">
            <span
              :class="[
                'text-[11px] font-bold',
                wk.weekIndex === 0 ? 'text-accent' : 'text-muted',
              ]"
            >
              {{ weekBadge(wk.weekIndex) }}
            </span>
            <span
              v-if="wk.hasShortfall"
              class="rounded bg-danger-soft px-1.5 py-0.5 text-[9px] font-bold text-danger-ink"
            >
              Short
            </span>
            <span
              v-else-if="wk.weekStart === store.forecast.tightestWeek.weekStart && store.forecast.reservedForUpcomingCents > 0"
              class="rounded bg-warning-soft px-1.5 py-0.5 text-[9px] font-bold text-warning-ink"
            >
              Tightest
            </span>
            <span
              v-else-if="wk.isHeavyWeek"
              class="rounded bg-accent-soft px-1.5 py-0.5 text-[9px] font-bold text-accent-ink"
            >
              Heavy
            </span>
          </div>
          <p class="mt-0.5 text-xs font-semibold text-ink truncate">
            {{ wk.weekLabel }}
          </p>
        </div>

        <div class="mt-2.5 space-y-1 border-t border-line/70 pt-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-muted">Bills</span>
            <span class="font-medium text-ink tabular-nums">
              {{ formatPhp(wk.totalPayablesDueCents, { compact: true, omitWholeZeroDecimals: true }) }}
            </span>
          </div>
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-muted">End</span>
            <span
              :class="[
                'font-bold tabular-nums',
                wk.projectedClosingCents < 0 ? 'text-danger' : 'text-success',
              ]"
            >
              {{ formatPhp(wk.projectedClosingCents, { compact: true, omitWholeZeroDecimals: true }) }}
            </span>
          </div>
        </div>
      </button>
    </div>
  </section>
</template>
