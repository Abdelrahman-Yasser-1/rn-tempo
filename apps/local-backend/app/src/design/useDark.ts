import { useEffect, useState } from 'react';

/** Dark is the default; only an explicit light tone on the root turns it off. */
function readDark(): boolean {
  return document.documentElement.dataset.tone !== 'light';
}

/** Editors follow the same root tone as CSS. */
export function useDark(): boolean {
  const [dark, setDark] = useState(readDark);
  useEffect(() => {
    const update = () => {
      setDark(readDark());
    };
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-tone'],
    });
    update();
    return () => {
      observer.disconnect();
    };
  }, []);
  return dark;
}
