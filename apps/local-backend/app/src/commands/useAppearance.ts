import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark' | 'system';
function rememberedTheme(): Theme {
  try {
    const value = localStorage.getItem('studio.theme.v1');
    if (value === 'light' || value === 'dark' || value === 'system') return value;
  } catch {
    /* Storage is optional. */
  }
  /* Night Yard is dark first: with nothing saved, the app opens dark. */
  return 'dark';
}
export function useAppearance() {
  const [theme, setTheme] = useState<Theme>(rememberedTheme);
  const [systemDark, setSystemDark] = useState(
    () =>
      typeof window.matchMedia !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const change = () => {
      setSystemDark(media.matches);
    };
    media.addEventListener('change', change);
    return () => {
      media.removeEventListener('change', change);
    };
  }, []);
  const tone = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  useEffect(() => {
    document.documentElement.dataset.tone = tone;
    try {
      localStorage.setItem('studio.theme.v1', theme);
    } catch {
      /* Do not block the in-memory preference. */
    }
  }, [theme, tone]);
  return {
    tone,
    theme,
    setTheme,
    toggleTheme: () => {
      setTheme(theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system');
    },
  };
}
