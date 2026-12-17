<script setup lang="ts">
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Plus,
  SlidersHorizontal,
} from 'lucide-vue-next';
import type { ResolvedPayableOccurrence } from '@/types/tracker';
import CategoryIcon from '@/components/common/CategoryIcon.vue';
import StatusPill from '@/components/common/StatusPill.vue';
import { formatShortDate, getRelativeDueLabel } from '@/domain/date';
import { formatPhp } from '@/domain/money';
import { useTrackerStore } from '@/stores/useTrackerStore';

const emit = defineEmits<{
  addPayable: [];
  openPaymentModal: [occurrence: ResolvedPayableOccurrence];
}>();

const store = useTrackerStore();

function handleQuickMarkPaid(occ: ResolvedPayableOccurrence) {
  store.quickMarkPaid({
    ruleId: occ.ruleId,
    occurrenceIndex: occ.occurrenceIndex,
    dueDate: occ.dueDate,
    remainingCents: occ.remainingCents,
    paymentMethod: occ.paymentMethod,
  });
}

function progressPercent(occ: ResolvedPayableOccurrence): number {
  if (occ.effectiveAmountCents <= 0) return 100;
  return Math.min(
    100,
    Math.round((occ.paidTotalCents / occ.effectiveAmountCents) * 100),
  );
}
</script>

<template>
  <div class="space-y-4">
    <!-- Overdue pinned section (visible on current week when any unpaid past-due bills exist) -->
    <section
      v-if="store.selectedWeekDetail.overduePayables.length > 0"
      aria-label="Overdue payables"
      class="rounded-2xl border border-danger/40 bg-danger-soft/30 p-4"
    >
      <div class="mb-3 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <AlertCircle class="h-4 w-4 text-danger" aria-hidden="true" />
          <h2 class="text-sm font-bold text-danger-ink">
            Overdue Payables ({{ store.selectedWeekDetail.overduePayables.length }})
          </h2>
        </div>
        <span class="text-xs font-bold text-danger-ink tabular-nums">
          {{ formatPhp(store.selectedWeekDetail.overdueUnpaidCents) }} unpaid
        </span>
      </div>

      <div class="space-y-2.5">
        <article
          v-for="occ in store.selectedWeekDetail.overduePayables"
          :key="occ.occurrenceId"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-surface p-3 shadow-xs"
        >
          <div class="flex min-w-0 items-center gap-3">
            <CategoryIcon :category="occ.category" />
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <h3 class="truncate text-sm font-semibold text-ink">
                  {{ occ.title }}
                </h3>
                <StatusPill status="overdue" :label="getRelativeDueLabel(occ.dueDate, store.today)" />
                <span
                  v-if="occ.installmentNumber"
                  class="rounded-full bg-surface-alt px-2 py-0.5 text-[10px] font-semibold text-muted tabular-nums"
                >
                  {{ occ.installmentNumber }}/{{ occ.totalInstallments }}
                </span>
                <span
                  v-if="occ.isVariableAmount"
                  class="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning-ink"
                >
                  Est.
                </span>
              </div>
              <p class="mt-0.5 text-xs text-muted">
                Due {{ formatShortDate(occ.dueDate) }}
                <span v-if="occ.paymentMethod"> • {{ occ.paymentMethod }}</span>
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <div class="text-right">
              <p class="text-sm font-bold text-ink tabular-nums">
                {{ formatPhp(occ.remainingCents) }}
              </p>
              <p
                v-if="occ.paidTotalCents > 0"
                class="text-[11px] text-success tabular-nums"
              >
                {{ formatPhp(occ.paidTotalCents) }} paid
              </p>
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
              @click="
                occ.isVariableAmount
                  ? emit('openPaymentModal', occ)
                  : handleQuickMarkPaid(occ)
              "
            >
              <Check class="h-3.5 w-3.5" aria-hidden="true" />
              {{ occ.isVariableAmount ? 'Confirm & Pay' : 'Mark Paid' }}
            </button>
            <button
              type="button"
              title="Adjust amount or record partial payment"
              aria-label="Payment details"
              class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:bg-surface-alt hover:text-ink"
              @click="emit('openPaymentModal', occ)"
            >
              <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </article>
      </div>
    </section>

    <!-- Due in Selected Week -->
    <section
      aria-label="Payables due this week"
      class="rounded-2xl border border-line bg-surface p-4 shadow-xs"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-semibold text-ink">
            Bills &amp; Payables Due ({{ store.selectedWeekDetail.weekLabel }})
          </h2>
          <p class="text-xs text-muted">
            Confirm variable amounts, pay in full, or log partial installments.
          </p>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-alt px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-surface-hover"
          @click="emit('addPayable')"
        >
          <Plus class="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Add Payable
        </button>
      </div>

      <div
        v-if="store.selectedWeekDetail.duePayables.length === 0"
        class="rounded-xl border border-dashed border-line bg-surface-alt/40 px-4 py-8 text-center"
      >
        <CheckCircle2 class="mx-auto h-7 w-7 text-success/80" aria-hidden="true" />
        <p class="mt-2 text-sm font-semibold text-ink">No bills due this week</p>
        <p class="mt-0.5 text-xs text-muted">
          Surplus cash rolls over cleanly toward upcoming due dates.
        </p>
      </div>

      <div v-else class="space-y-2.5">
        <article
          v-for="occ in store.selectedWeekDetail.duePayables"
          :key="occ.occurrenceId"
          :class="[
            'rounded-xl border p-3 transition',
            occ.status === 'paid'
              ? 'border-line bg-surface-alt/35 opacity-85'
              : occ.status === 'skipped'
                ? 'border-dashed border-line bg-surface-alt/25 opacity-70'
                : 'border-line bg-surface hover:border-line-strong',
          ]"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <CategoryIcon :category="occ.category" />
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <h3
                    :class="[
                      'truncate text-sm font-semibold text-ink',
                      occ.status === 'paid' || occ.status === 'skipped'
                        ? 'line-through decoration-muted/60'
                        : '',
                    ]"
                  >
                    {{ occ.title }}
                  </h3>
                  <StatusPill :status="occ.status" />
                  <span
                    v-if="occ.installmentNumber"
                    class="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-ink tabular-nums"
                  >
                    {{ occ.installmentNumber }}/{{ occ.totalInstallments }}
                  </span>
                  <span
                    v-if="occ.isVariableAmount && !occ.isOverriddenAmount"
                    class="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning-ink"
                  >
                    Est.
                  </span>
                  <span
                    v-if="occ.autopay"
                    class="rounded-full bg-surface-alt px-2 py-0.5 text-[10px] font-medium text-muted"
                  >
                    Auto
                  </span>
                </div>
                <p class="mt-0.5 text-xs text-muted">
                  {{ formatShortDate(occ.dueDate) }}
                  <span v-if="occ.status !== 'paid' && occ.status !== 'skipped'">
                    • {{ getRelativeDueLabel(occ.dueDate, store.today) }}
                  </span>
                  <span v-if="occ.paymentMethod"> • {{ occ.paymentMethod }}</span>
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <div class="text-right">
                <p class="text-sm font-bold text-ink tabular-nums">
                  {{
                    occ.status === 'paid'
                      ? formatPhp(occ.paidTotalCents)
                      : formatPhp(occ.remainingCents)
                  }}
                </p>
                <p
                  v-if="occ.status === 'partial'"
                  class="text-[11px] text-muted tabular-nums"
                >
                  {{ formatPhp(occ.paidTotalCents) }} / {{ formatPhp(occ.effectiveAmountCents) }}
                </p>
              </div>

              <template v-if="occ.status !== 'paid' && occ.status !== 'skipped'">
                <button
                  type="button"
                  :class="[
                    'inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition',
                    occ.isVariableAmount
                      ? 'bg-indigo-600 hover:bg-indigo-700'
                      : 'bg-emerald-600 hover:bg-emerald-700',
                  ]"
                  @click="
                    occ.isVariableAmount
                      ? emit('openPaymentModal', occ)
                      : handleQuickMarkPaid(occ)
                  "
                >
                  <Check class="h-3.5 w-3.5" aria-hidden="true" />
                  {{ occ.isVariableAmount ? 'Confirm & Pay' : 'Mark Paid' }}
                </button>
                <button
                  type="button"
                  title="Edit amount or partial payment"
                  aria-label="Edit or partial payment"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:bg-surface-alt hover:text-ink"
                  @click="emit('openPaymentModal', occ)"
                >
                  <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </template>

              <button
                v-else
                type="button"
                class="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition hover:bg-surface-alt hover:text-ink"
                @click="emit('openPaymentModal', occ)"
              >
                {{ occ.status === 'skipped' ? 'Restore' : 'Details / Undo' }}
              </button>
            </div>
          </div>

          <div
            v-if="occ.status === 'partial'"
            class="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-alt"
          >
            <div
              class="h-full rounded-full bg-amber-500 transition-all"
              :style="{ width: `${progressPercent(occ)}%` }"
            />
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
