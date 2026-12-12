import { useEffect, useState, type ReactNode } from 'react';
import type { GuideScreen } from './parser';
import './guide.css';
type Tips = Readonly<{ enabled: boolean; dismissed: readonly string[] }>;
const DISMISSED = 'mockyard.tips.dismissed';
const ENABLED = 'mockyard.tips.enabled';
const EVENT = 'mockyard.tips.changed';
/** Tours a user has finished or left (J5). Reset clears them with the tips. */
export const TOURS_SEEN = 'mockyard.tours.seen';
function readTips(): Tips {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DISMISSED) ?? '[]');
    return { enabled: localStorage.getItem(ENABLED) !== 'false', dismissed: Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [] };
  } catch { return { enabled: true, dismissed: [] }; }
}
export function useTips() {
  const [tips, setTips] = useState(readTips);
  useEffect(() => {
    const update = (event: Event) => { if (event instanceof CustomEvent) setTips(event.detail as Tips); };
    const storage = () => { setTips(readTips()); };
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', storage);
    return () => { window.removeEventListener(EVENT, update); window.removeEventListener('storage', storage); };
  }, []);
  const save = (next: Tips) => {
    try {
      localStorage.setItem(DISMISSED, JSON.stringify(next.dismissed));
      localStorage.setItem(ENABLED, JSON.stringify(next.enabled));
    } catch { /* The preference still works for this window when storage is unavailable. */ }
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  };
  return { ...tips, setEnabled: (enabled: boolean) => { save({ ...tips, enabled }); },
    reset: () => {
      try { localStorage.removeItem(TOURS_SEEN); } catch { /* Tours fall back to unseen in this window. */ }
      save({ ...tips, dismissed: [] });
    },
    dismiss: (id: string) => { save({ ...tips, dismissed: [...new Set([...tips.dismissed, id])] }); } };
}
export function Tip({ id, screen, children }: Readonly<{ id: string; screen: GuideScreen; children: ReactNode }>) {
  const tips = useTips();
  if (!tips.enabled || tips.dismissed.includes(id)) return null;
  return <div className="guide-tip" data-screen={screen}><span>{children}</span><button type="button" aria-label="Dismiss tip" onClick={() => { tips.dismiss(id); }}>✕</button></div>;
}
