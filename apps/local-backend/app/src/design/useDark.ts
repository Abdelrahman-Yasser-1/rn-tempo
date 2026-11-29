import { useEffect, useState } from 'react';

function readDark(): boolean {
  const tone = document.documentElement.dataset.tone;
  if (tone === 'light' || tone === 'dark') return tone === 'dark';
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

/** Editors follow the same root tone as CSS, falling back to the OS outside Studio. */
export function useDark(): boolean {
  const [dark, setDark] = useState(readDark);
  useEffect(() => {
    const update = () => {
      setDark(readDark());
    };
    const media =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : undefined;
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-tone'],
    });
    media?.addEventListener('change', update);
    update();
    return () => {
      observer.disconnect();
      media?.removeEventListener('change', update);
    };
  }, []);
  return dark;
}
