<script setup lang="ts">
import { Moon, Sun } from 'lucide-vue-next';
import { useTheme } from '@/composables/useTheme';

const { resolvedScheme, toggleTheme } = useTheme();
</script>

<template>
  <button
    type="button"
    :aria-label="
      resolvedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
    "
    :title="
      resolvedScheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
    "
    class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:bg-surface-alt hover:text-ink"
    @click="toggleTheme"
  >
    <Sun v-if="resolvedScheme === 'dark'" class="h-4 w-4" aria-hidden="true" />
    <Moon v-else class="h-4 w-4" aria-hidden="true" />
  </button>
</template>
