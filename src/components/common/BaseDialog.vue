<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue';
import { X } from 'lucide-vue-next';

interface Props {
  open: boolean;
  title: string;
  subtitle?: string;
  wide?: boolean;
  closeOnBackdrop?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  wide: false,
  closeOnBackdrop: true,
});

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const dialogRef = ref<HTMLDialogElement | null>(null);
const titleId = useId();
let pressedOutside = false;

function isPointerOutsideDialog(e: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  );
}

function handlePointerDown(e: PointerEvent) {
  if (!props.closeOnBackdrop || 'closedBy' in HTMLDialogElement.prototype) return;
  const dlg = dialogRef.value;
  if (!dlg) return;
  pressedOutside = isPointerOutsideDialog(e, dlg);
}

function handlePointerUp(e: PointerEvent) {
  if (!props.closeOnBackdrop || 'closedBy' in HTMLDialogElement.prototype) return;
  const dlg = dialogRef.value;
  if (!dlg) return;
  if (pressedOutside && isPointerOutsideDialog(e, dlg)) {
    dlg.close();
  }
  pressedOutside = false;
}

function handleNativeClose() {
  if (dialogRef.value) {
    dialogRef.value.returnValue = '';
  }
  emit('update:open', false);
}

function handleNativeCancel(e: Event) {
  if (!props.closeOnBackdrop) {
    e.preventDefault();
  }
}

function requestClose() {
  dialogRef.value?.close();
}

function syncDialogState(isOpen: boolean) {
  const dlg = dialogRef.value;
  if (!dlg || !dlg.isConnected) return;
  if (isOpen && !dlg.open) {
    dlg.showModal();
  } else if (!isOpen && dlg.open) {
    dlg.close();
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick();
    syncDialogState(isOpen);
  },
);

onMounted(() => {
  syncDialogState(props.open);
});

onUnmounted(() => {
  if (dialogRef.value?.open) {
    dialogRef.value.close();
  }
});
</script>

<template>
  <dialog
    ref="dialogRef"
    :class="[wide ? 'dialog-wide' : '']"
    :closedby="closeOnBackdrop ? 'any' : 'none'"
    :aria-labelledby="titleId"
    @close="handleNativeClose"
    @cancel="handleNativeCancel"
    @pointerdown="handlePointerDown"
    @pointerup="handlePointerUp"
  >
    <div class="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
      <div class="min-w-0">
        <h1 :id="titleId" class="text-base font-semibold text-ink sm:text-lg">
          {{ title }}
        </h1>
        <p v-if="subtitle" class="mt-0.5 text-xs text-muted sm:text-sm">
          {{ subtitle }}
        </p>
      </div>
      <button
        v-if="closeOnBackdrop"
        type="button"
        aria-label="Close dialog"
        class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-surface-alt hover:text-ink"
        @click="requestClose"
      >
        <X class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <div class="overflow-y-auto px-5 py-4">
      <slot />
    </div>

    <div
      v-if="$slots.footer"
      class="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-surface-alt/60 px-5 py-3.5"
    >
      <slot name="footer" />
    </div>
  </dialog>
</template>
