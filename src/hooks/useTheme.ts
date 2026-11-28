import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'kazita_theme';

function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'dark') return 'dark';
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function applyThemeToDom(mode: ThemeMode): boolean {
  const isDark = mode === 'dark';
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
  }
  return isDark;
}

export function useTheme() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => readStoredTheme());
  const [isDark, setIsDark] = useState<boolean>(() => applyThemeToDom(readStoredTheme()));

  useEffect(() => {
    setIsDark(applyThemeToDom(themeMode));
    try {
      window.localStorage.setItem(STORAGE_KEY, themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
  }, []);

  return { themeMode, isDark, toggleTheme, setThemeMode };
}
