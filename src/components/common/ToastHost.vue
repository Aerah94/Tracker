<script setup lang="ts">
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-vue-next';
import { useTrackerStore } from '@/stores/useTrackerStore';

const store = useTrackerStore();
</script>

<template>
  <div
    class="pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2"
    aria-live="polite"
  >
    <div
      v-for="toast in store.toasts"
      :key="toast.id"
      class="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs font-medium text-ink shadow-lg"
    >
      <CheckCircle2
        v-if="toast.tone === 'success'"
        class="h-4 w-4 shrink-0 text-success"
        aria-hidden="true"
      />
      <AlertTriangle
        v-else-if="toast.tone === 'warning'"
        class="h-4 w-4 shrink-0 text-warning"
        aria-hidden="true"
      />
      <Info v-else class="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
      <span class="flex-1">{{ toast.message }}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        class="rounded-md p-0.5 text-muted hover:bg-surface-alt hover:text-ink"
        @click="store.dismissToast(toast.id)"
      >
        <X class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
