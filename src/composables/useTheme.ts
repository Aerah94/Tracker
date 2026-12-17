import { computed, ref } from 'vue';
import { THEME_STORAGE_KEY } from '@/services/storage';

export type ThemePreference = 'system' | 'light' | 'dark';

const storedPreference = ref<ThemePreference>(readStoredPreference());
const osDark = ref<boolean>(
  typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches,
);

let initialized = false;

function readStoredPreference(): ThemePreference {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // Ignore storage read errors
  }
  return 'system';
}

function applyMetaContent(pref: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pref === 'system' ? 'light dark' : pref;
  }
}

export function initThemeSync(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  osDark.value = mq.matches;
  mq.addEventListener('change', (e) => {
    osDark.value = e.matches;
  });

  window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY) {
      const next = readStoredPreference();
      storedPreference.value = next;
      applyMetaContent(next);
    }
  });

  applyMetaContent(storedPreference.value);
}

export function useTheme() {
  initThemeSync();

  const osDefault = computed<'light' | 'dark'>(() =>
    osDark.value ? 'dark' : 'light',
  );

  const resolvedScheme = computed<'light' | 'dark'>(() =>
    storedPreference.value === 'system' ? osDefault.value : storedPreference.value,
  );

  function setThemePreference(pref: ThemePreference): void {
    storedPreference.value = pref;
    try {
      if (pref === 'system') {
        localStorage.removeItem(THEME_STORAGE_KEY);
      } else {
        localStorage.setItem(THEME_STORAGE_KEY, pref);
      }
    } catch {
      // Non-fatal
    }
    applyMetaContent(pref);
  }

  /**
   * 2-state quick toggle per Modern Web Guidance:
   * flips rendered scheme; if target matches OS default, clears override so system remains tracked.
   */
  function toggleTheme(): void {
    const target: 'light' | 'dark' =
      resolvedScheme.value === 'dark' ? 'light' : 'dark';
    if (target === osDefault.value) {
      setThemePreference('system');
    } else {
      setThemePreference(target);
    }
  }

  return {
    preference: storedPreference,
    osDefault,
    resolvedScheme,
    setThemePreference,
    toggleTheme,
  };
}
