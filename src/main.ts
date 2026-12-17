import { createApp } from 'vue';
import { createPinia } from 'pinia';
import './style.css';
import { initThemeSync } from '@/composables/useTheme';

async function bootstrap() {
  if (typeof globalThis.Temporal === 'undefined') {
    const mod = await import('temporal-polyfill');
    globalThis.Temporal = mod.Temporal;
  }

  initThemeSync();

  const { default: App } = await import('./App.vue');
  const app = createApp(App);
  app.use(createPinia());
  app.mount('#app');
}

bootstrap();
