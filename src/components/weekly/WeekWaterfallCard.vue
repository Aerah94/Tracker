<script setup lang="ts">
import { computed } from 'vue';
import { formatPhp } from '@/domain/money';
import { useTrackerStore } from '@/stores/useTrackerStore';

const store = useTrackerStore();
const wk = computed(() => store.selectedWeekDetail);
</script>

<template>
  <section
    aria-label="Weekly cashflow breakdown"
    class="rounded-2xl border border-line bg-surface p-4 shadow-xs"
  >
    <div class="mb-3 flex items-center justify-between">
      <h2 class="text-sm font-semibold text-ink">Weekly Cash Waterfall</h2>
      <span class="text-xs font-medium text-muted">{{ wk.weekLabel }}</span>
    </div>

    <dl class="space-y-2 text-xs sm:text-sm">
      <div class="flex items-center justify-between gap-2">
        <dt class="text-muted">Opening Rollover</dt>
        <dd class="font-semibold text-ink tabular-nums">
          {{ formatPhp(wk.openingBalanceCents) }}
        </dd>
      </div>

      <div class="flex items-center justify-between gap-2">
        <dt class="flex items-center gap-1.5 text-muted">
          <span>Salary &amp; Extra Income</span>
          <span
            v-if="!wk.hasLoggedSalary && wk.projectedSalaryCents > 0"
            class="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent-ink"
          >
            Projected
          </span>
          <span
            v-else-if="wk.hasLoggedSalary"
            class="rounded bg-success-soft px-1.5 py-0.5 text-[10px] font-semibold text-success-ink"
          >
            Confirmed
          </span>
        </dt>
        <dd class="font-semibold text-success tabular-nums">
          {{ formatPhp(wk.totalIncomeCents, { signed: true }) }}
        </dd>
      </div>

      <div
        v-if="wk.paidPayablesCents > 0"
        class="flex items-center justify-between gap-2"
      >
        <dt class="text-muted">Bills Paid This Week</dt>
        <dd class="font-medium text-ink tabular-nums">
          -{{ formatPhp(wk.paidPayablesCents) }}
        </dd>
      </div>

      <div
        v-if="wk.overdueUnpaidCents > 0"
        class="flex items-center justify-between gap-2"
      >
        <dt class="text-danger">Overdue Unpaid Bills</dt>
        <dd class="font-semibold text-danger tabular-nums">
          -{{ formatPhp(wk.overdueUnpaidCents) }}
        </dd>
      </div>

      <div class="flex items-center justify-between gap-2">
        <dt class="text-muted">Remaining Bills Due</dt>
        <dd class="font-medium text-ink tabular-nums">
          -{{ formatPhp(wk.dueUnpaidCents) }}
        </dd>
      </div>

      <div class="flex items-center justify-between gap-2">
        <dt class="text-muted">Everyday Expenses</dt>
        <dd class="font-medium text-ink tabular-nums">
          -{{ formatPhp(wk.dailyExpensesCents) }}
        </dd>
      </div>

      <div
        v-if="wk.savingsTargetCents > 0"
        class="flex items-center justify-between gap-2"
      >
        <dt class="text-muted">Weekly Savings Goal</dt>
        <dd class="font-medium text-accent tabular-nums">
          -{{ formatPhp(wk.savingsTargetCents) }}
        </dd>
      </div>

      <div class="flex items-center justify-between gap-2 border-t border-line pt-2.5">
        <dt class="font-semibold text-ink">Projected Rollover Out</dt>
        <dd
          :class="[
            'text-base font-bold tabular-nums',
            wk.projectedClosingCents < 0 ? 'text-danger' : 'text-success',
          ]"
        >
          {{ formatPhp(wk.projectedClosingCents) }}
        </dd>
      </div>
    </dl>
  </section>
</template>
