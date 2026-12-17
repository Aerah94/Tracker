<script setup lang="ts">
import { computed } from 'vue';
import type { PayableOccurrenceStatus } from '@/types/tracker';

interface Props {
  status: PayableOccurrenceStatus | 'active' | 'paused' | 'completed';
  label?: string;
}

const props = defineProps<Props>();

const meta = computed(() => {
  switch (props.status) {
    case 'paid':
    case 'completed':
      return {
        text: props.label ?? (props.status === 'completed' ? 'Completed' : 'Paid'),
        cls: 'bg-success-soft text-success-ink',
      };
    case 'partial':
      return {
        text: props.label ?? 'Partial',
        cls: 'bg-amber-500/15 text-warning-ink',
      };
    case 'overdue':
      return {
        text: props.label ?? 'Overdue',
        cls: 'bg-danger-soft text-danger-ink',
      };
    case 'due_today':
      return {
        text: props.label ?? 'Due Today',
        cls: 'bg-warning-soft text-warning-ink',
      };
    case 'skipped':
    case 'paused':
      return {
        text: props.label ?? (props.status === 'paused' ? 'Paused' : 'Skipped'),
        cls: 'bg-surface-alt text-muted',
      };
    case 'active':
      return {
        text: props.label ?? 'Active',
        cls: 'bg-accent-soft text-accent-ink',
      };
    default:
      return {
        text: props.label ?? 'Upcoming',
        cls: 'bg-surface-alt text-muted',
      };
  }
});
</script>

<template>
  <span
    :class="[
      'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap',
      meta.cls,
    ]"
  >
    {{ meta.text }}
  </span>
</template>
