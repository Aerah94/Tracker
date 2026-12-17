<script setup lang="ts">
import { computed, ref } from 'vue';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-vue-next';
import type { IsoDate, ResolvedPayableOccurrence } from '@/types/tracker';
import {
  addDays,
  formatMonthYear,
  formatWeekRange,
  getMonthCalendarWeeks,
  parseDate,
  weekdayName,
} from '@/domain/date';
import { formatPhp } from '@/domain/money';
import { generateOccurrencesInRange } from '@/domain/recurrence';
import { computeSingleWeekDetail } from '@/domain/cashflow';
import { useTrackerStore } from '@/stores/useTrackerStore';

const emit = defineEmits<{
  openPaymentModal: [occurrence: ResolvedPayableOccurrence];
  addPayableOnDate: [date: IsoDate];
}>();

const store = useTrackerStore();

const initialDate = parseDate(store.today);
const viewYear = ref(initialDate.year);
const viewMonth = ref(initialDate.month);

function shiftMonth(delta: number) {
  const ym = Temporal.PlainYearMonth.from({
    year: viewYear.value,
    month: viewMonth.value,
  }).add({ months: delta });
  viewYear.value = ym.year;
  viewMonth.value = ym.month;
}

function resetToCurrentMonth() {
  const d = parseDate(store.today);
  viewYear.value = d.year;
  viewMonth.value = d.month;
}

const weekdayHeaders = computed(() => {
  const start = store.state.settings.paydayWeekday;
  const cols: string[] = [];
  for (let i = 0; i < 7; i++) {
    const wd = ((start - 1 + i) % 7) + 1;
    cols.push(weekdayName(wd).slice(0, 3));
  }
  return cols;
});

const calendarRows = computed(() => {
  const startDay = store.state.settings.paydayWeekday;
  const weekStarts = getMonthCalendarWeeks(viewYear.value, viewMonth.value, startDay);
  if (weekStarts.length === 0) return [];

  const gridStart = weekStarts[0];
  const gridEnd = addDays(weekStarts[weekStarts.length - 1], 6);

  const occs = generateOccurrencesInRange({
    rules: store.state.payableRules,
    overrides: store.state.payableOverrides,
    rangeStart: gridStart,
    rangeEnd: gridEnd,
    today: store.today,
    paydayWeekday: startDay,
  });

  const byDate = new Map<IsoDate, ResolvedPayableOccurrence[]>();
  for (const o of occs) {
    const list = byDate.get(o.dueDate) ?? [];
    list.push(o);
    byDate.set(o.dueDate, list);
  }

  return weekStarts.map((wkStart) => {
    const summary = computeSingleWeekDetail(store.state, wkStart, store.today);
    const days = Array.from({ length: 7 }, (_, i) => {
      const iso = addDays(wkStart, i);
      const plain = parseDate(iso);
      return {
        iso,
        dayNum: plain.day,
        inCurrentMonth: plain.month === viewMonth.value,
        isToday: iso === store.today,
        isPayday: i === 0,
        payables: byDate.get(iso) ?? [],
      };
    });
    return {
      weekStart: wkStart,
      weekLabel: formatWeekRange(wkStart),
      summary,
      days,
    };
  });
});

function chipStyle(occ: ResolvedPayableOccurrence): string {
  if (occ.status === 'paid') return 'bg-success-soft text-success-ink';
  if (occ.status === 'overdue') return 'bg-danger-soft text-danger-ink';
  if (occ.status === 'partial' || occ.status === 'due_today') {
    return 'bg-warning-soft text-warning-ink';
  }
  if (occ.status === 'skipped') return 'bg-surface-alt text-muted line-through';
  return 'bg-accent-soft text-accent-ink';
}
</script>

<template>
  <div class="space-y-4">
    <!-- Header Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-xs">
      <div class="flex items-center gap-2">
        <button
          type="button"
          aria-label="Previous month"
          class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-surface text-muted hover:bg-surface-alt hover:text-ink"
          @click="shiftMonth(-1)"
        >
          <ChevronLeft class="h-4 w-4" aria-hidden="true" />
        </button>
        <h2 class="min-w-40 text-center text-base font-bold text-ink">
          {{ formatMonthYear(viewYear, viewMonth) }}
        </h2>
        <button
          type="button"
          aria-label="Next month"
          class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-surface text-muted hover:bg-surface-alt hover:text-ink"
          @click="shiftMonth(1)"
        >
          <ChevronRight class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="ml-1 rounded-xl border border-line px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surface-alt hover:text-ink"
          @click="resetToCurrentMonth"
        >
          This Month
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2 text-[11px] font-medium">
        <span class="rounded-full bg-success-soft px-2 py-0.5 text-success-ink">Paid</span>
        <span class="rounded-full bg-accent-soft px-2 py-0.5 text-accent-ink">Upcoming</span>
        <span class="rounded-full bg-warning-soft px-2 py-0.5 text-warning-ink">Due Today / Partial</span>
        <span class="rounded-full bg-danger-soft px-2 py-0.5 text-danger-ink">Overdue</span>
      </div>
    </div>

    <!-- Desktop Pay-Week Calendar Grid -->
    <div class="hidden overflow-x-auto rounded-2xl border border-line bg-surface shadow-xs lg:block">
      <div class="grid min-w-[920px] grid-cols-8 border-b border-line bg-surface-alt text-xs font-semibold uppercase tracking-wide text-muted">
        <div
          v-for="wd in weekdayHeaders"
          :key="wd"
          class="border-r border-line px-3 py-2.5"
        >
          {{ wd }}
        </div>
        <div class="px-3 py-2.5 text-right">Week Rollover</div>
      </div>

      <div
        v-for="row in calendarRows"
        :key="row.weekStart"
        class="grid min-w-[920px] grid-cols-8 border-b border-line last:border-b-0"
      >
        <div
          v-for="day in row.days"
          :key="day.iso"
          :class="[
            'group flex min-h-28 flex-col gap-1 border-r border-line p-2 transition',
            !day.inCurrentMonth ? 'bg-surface-alt/35 opacity-70' : 'bg-surface',
            day.isToday ? 'ring-2 ring-inset ring-accent' : '',
          ]"
        >
          <div class="flex items-center justify-between gap-1">
            <span
              :class="[
                'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                day.isToday ? 'bg-indigo-600 text-white' : 'text-ink',
              ]"
            >
              {{ day.dayNum }}
            </span>

            <button
              type="button"
              :aria-label="`Add payable on ${day.iso}`"
              title="Add payable on this date"
              class="rounded p-0.5 text-muted opacity-0 transition group-hover:opacity-100 hover:bg-surface-alt hover:text-ink focus:opacity-100"
              @click="emit('addPayableOnDate', day.iso)"
            >
              <Plus class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div
            v-if="day.isPayday"
            class="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-success-ink truncate tabular-nums"
          >
            {{
              row.summary.hasLoggedSalary
                ? `Payday ${formatPhp(row.summary.salaryEntries.reduce((s, e) => s + e.netPhpCents, 0), { compact: true, omitWholeZeroDecimals: true })}`
                : `Est. Pay ${formatPhp(row.summary.projectedSalaryCents, { compact: true, omitWholeZeroDecimals: true })}`
            }}
          </div>

          <button
            v-for="occ in day.payables"
            :key="occ.occurrenceId"
            type="button"
            :class="[
              'flex w-full items-center justify-between gap-1 rounded-md px-1.5 py-0.5 text-left text-[10px] font-semibold transition hover:opacity-80',
              chipStyle(occ),
            ]"
            @click="emit('openPaymentModal', occ)"
          >
            <span class="truncate">{{ occ.title }}</span>
            <span class="shrink-0 tabular-nums">
              {{ formatPhp(occ.status === 'paid' ? occ.paidTotalCents : occ.remainingCents, { compact: true, omitWholeZeroDecimals: true }) }}
            </span>
          </button>
        </div>

        <!-- Week Summary Column -->
        <button
          type="button"
          class="flex flex-col justify-between bg-surface-alt/40 p-2.5 text-right transition hover:bg-surface-alt"
          @click="store.jumpToWeek(row.weekStart)"
        >
          <div>
            <span class="block text-[11px] font-semibold text-ink">
              {{ row.weekLabel }}
            </span>
            <span class="mt-1 block text-[11px] text-muted tabular-nums">
              Bills: {{ formatPhp(row.summary.totalPayablesDueCents, { omitWholeZeroDecimals: true }) }}
            </span>
          </div>
          <div class="pt-2">
            <span class="block text-[10px] font-medium text-muted">End Rollover</span>
            <span
              :class="[
                'text-xs font-bold tabular-nums',
                row.summary.projectedClosingCents < 0 ? 'text-danger' : 'text-success',
              ]"
            >
              {{ formatPhp(row.summary.projectedClosingCents, { omitWholeZeroDecimals: true }) }}
            </span>
          </div>
        </button>
      </div>
    </div>

    <!-- Mobile / Tablet Weekly Stack View -->
    <div class="space-y-3 lg:hidden">
      <article
        v-for="row in calendarRows"
        :key="row.weekStart"
        class="rounded-2xl border border-line bg-surface p-3.5 shadow-xs"
      >
        <div class="mb-2.5 flex items-center justify-between gap-2 border-b border-line pb-2">
          <div>
            <h3 class="text-sm font-bold text-ink">{{ row.weekLabel }}</h3>
            <p class="text-[11px] text-muted tabular-nums">
              Bills: {{ formatPhp(row.summary.totalPayablesDueCents) }} • End:
              <strong :class="row.summary.projectedClosingCents < 0 ? 'text-danger' : 'text-success'">
                {{ formatPhp(row.summary.projectedClosingCents) }}
              </strong>
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent-ink"
            @click="store.jumpToWeek(row.weekStart)"
          >
            Open Week
          </button>
        </div>

        <div class="space-y-1.5">
          <div
            v-for="day in row.days.filter((d) => d.isPayday || d.payables.length > 0 || d.isToday)"
            :key="day.iso"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-alt/40 px-2.5 py-2 text-xs"
          >
            <span :class="['font-semibold', day.isToday ? 'text-accent' : 'text-ink']">
              {{ day.iso }} {{ day.isToday ? '(Today)' : '' }}
            </span>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-if="day.isPayday"
                class="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-success-ink tabular-nums"
              >
                Payday
              </span>
              <button
                v-for="occ in day.payables"
                :key="occ.occurrenceId"
                type="button"
                :class="['rounded px-2 py-0.5 text-[11px] font-semibold', chipStyle(occ)]"
                @click="emit('openPaymentModal', occ)"
              >
                {{ occ.title }} • {{ formatPhp(occ.status === 'paid' ? occ.paidTotalCents : occ.remainingCents) }}
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
