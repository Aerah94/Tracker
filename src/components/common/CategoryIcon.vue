<script setup lang="ts">
import { computed } from 'vue';
import {
  Briefcase,
  Car,
  CreditCard,
  HeartPulse,
  Home,
  Landmark,
  MoreHorizontal,
  Repeat,
  Send,
  ShoppingBag,
  ShoppingCart,
  Utensils,
  Wifi,
  Zap,
} from 'lucide-vue-next';
import type { ExpenseCategory } from '@/types/tracker';
import { CATEGORY_COLOR_MAP } from '@/domain/categories';

interface Props {
  category: ExpenseCategory | string;
  size?: 'sm' | 'md';
}

const props = withDefaults(defineProps<Props>(), {
  size: 'md',
});

const iconComponent = computed(() => {
  switch (props.category) {
    case 'Housing':
      return Home;
    case 'Utilities':
      return Zap;
    case 'Groceries':
      return ShoppingCart;
    case 'Food & Dining':
      return Utensils;
    case 'Transportation':
      return Car;
    case 'Internet & Mobile':
      return Wifi;
    case 'Credit Cards':
      return CreditCard;
    case 'Loans & Installments':
      return Landmark;
    case 'Subscriptions':
      return Repeat;
    case 'Healthcare':
      return HeartPulse;
    case 'Insurance & Gov':
      return Briefcase;
    case 'Family & Remittance':
      return Send;
    case 'Personal & Shopping':
      return ShoppingBag;
    default:
      return MoreHorizontal;
  }
});

const colorClass = computed(() => {
  return (
    CATEGORY_COLOR_MAP[props.category as ExpenseCategory] ??
    'bg-slate-500/12 text-slate-600 dark:text-slate-300'
  );
});
</script>

<template>
  <span
    :class="[
      'inline-flex shrink-0 items-center justify-center rounded-xl',
      colorClass,
      size === 'sm' ? 'h-7 w-7' : 'h-9 w-9',
    ]"
    :title="category"
    aria-hidden="true"
  >
    <component :is="iconComponent" :class="size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'" />
  </span>
</template>
