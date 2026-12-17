<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { AlertTriangle } from 'lucide-vue-next';
import BaseDialog from '@/components/common/BaseDialog.vue';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'accent';
}

const props = withDefaults(defineProps<Props>(), {
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  tone: 'danger',
});

const emit = defineEmits<{
  'update:open': [value: boolean];
  confirm: [];
}>();

const cancelButtonRef = ref<HTMLButtonElement | null>(null);

watch(
  () => props.open,
  async (val) => {
    if (val) {
      await nextTick();
      cancelButtonRef.value?.focus();
    }
  },
);

function onConfirm() {
  emit('confirm');
  emit('update:open', false);
}
</script>

<template>
  <BaseDialog
    :open="open"
    :title="title"
    @update:open="emit('update:open', $event)"
  >
    <div class="flex items-start gap-3">
      <div
        :class="[
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
          tone === 'danger'
            ? 'bg-danger-soft text-danger'
            : tone === 'warning'
              ? 'bg-warning-soft text-warning'
              : 'bg-accent-soft text-accent',
        ]"
      >
        <AlertTriangle class="h-5 w-5" aria-hidden="true" />
      </div>
      <p class="pt-1 text-sm leading-relaxed text-muted">
        {{ message }}
      </p>
    </div>

    <template #footer>
      <button
        ref="cancelButtonRef"
        type="button"
        autofocus
        class="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface-alt"
        @click="emit('update:open', false)"
      >
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        :class="[
          'rounded-xl px-4 py-2 text-sm font-semibold text-white transition',
          tone === 'danger'
            ? 'bg-red-600 hover:bg-red-700'
            : tone === 'warning'
              ? 'bg-amber-600 hover:bg-amber-700'
              : 'bg-indigo-600 hover:bg-indigo-700',
        ]"
        @click="onConfirm"
      >
        {{ confirmLabel }}
      </button>
    </template>
  </BaseDialog>
</template>
