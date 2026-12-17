<script setup lang="ts">
import {
  CalendarDays,
  CalendarRange,
  ListOrdered,
  Plus,
  Receipt,
  Settings,
  Wallet,
} from 'lucide-vue-next';
import type { AppTab } from '@/types/tracker';
import ThemeToggle from '@/components/common/ThemeToggle.vue';
import { weekdayName } from '@/domain/date';
import { useTrackerStore } from '@/stores/useTrackerStore';

const emit = defineEmits<{
  openPayday: [];
  openExpense: [];
}>();

const store = useTrackerStore();

const tabs: { id: AppTab; label: string; icon: unknown }[] = [
  { id: 'week', label: 'This Week', icon: CalendarRange },
  { id: 'payables', label: 'Payables', icon: Receipt },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'ledger', label: 'Ledger', icon: ListOrdered },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function cycleText(): string {
  const d = store.state.settings.paydayWeekday;
  const end = d === 1 ? 7 : d - 1;
  return `${weekdayName(d).slice(0, 3)} → ${weekdayName(end).slice(0, 3)} Cycle`;
}
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div class="flex flex-wrap items-center justify-between gap-3 py-3">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Wallet class="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-base font-bold tracking-tight text-ink sm:text-lg">
                WeeklyPayTracker
              </span>
              <span class="hidden rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink sm:inline-flex">
                {{ cycleText() }}
              </span>
            </div>
            <p class="text-xs text-muted">
              {{ store.state.settings.sourceCurrency }} → PHP weekly salary &amp; due-date cashflow
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:bg-surface-alt"
            @click="emit('openPayday')"
          >
            <Plus class="h-3.5 w-3.5 text-success" aria-hidden="true" />
            <span>Log Payday</span>
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            @click="emit('openExpense')"
          >
            <Plus class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Expense</span>
          </button>
          <ThemeToggle />
        </div>
      </div>

      <nav
        aria-label="Primary sections"
        class="-mb-px flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0"
      >
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          :aria-current="store.activeTab === tab.id ? 'page' : undefined"
          :class="[
            'inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition sm:text-sm',
            store.activeTab === tab.id
              ? 'border-accent text-accent'
              : 'border-transparent text-muted hover:border-line-strong hover:text-ink',
          ]"
          @click="store.activeTab = tab.id"
        >
          <component :is="tab.icon" class="h-4 w-4" aria-hidden="true" />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.id === 'week' && store.forecast.overdueCount > 0"
            class="rounded-full bg-danger-soft px-1.5 py-0.5 text-[10px] font-bold text-danger-ink tabular-nums"
          >
            {{ store.forecast.overdueCount }}
          </span>
        </button>
      </nav>
    </div>
  </header>
</template>
