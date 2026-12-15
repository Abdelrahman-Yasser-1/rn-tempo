import { useState } from 'react';
import type { ShowTarget } from './checklist';
import { pickSuggestion, suggestionId } from './discovery';
import { useTips } from './Tip';
import type { UsageFlag } from './usage';
import './guide.css';

/**
 * One suggestion on Home for a feature not tried yet (A8, T17.J6), from local usage flags only. Dismiss hides that
 * suggestion for good and shows no other until the app opens again. Hide tips hides it too.
 */
export function DidYouKnow({ used, onShowMe }: Readonly<{ used: ReadonlySet<UsageFlag>; onShowMe: (target: ShowTarget) => void }>) {
  const tips = useTips();
  const [done, setDone] = useState(false);
  const [suggestion] = useState(() => pickSuggestion(used, tips.dismissed));
  if (!tips.enabled || done || suggestion === null || used.has(suggestion.flag)) return null;
  return (
    <aside className="guide-did-you-know" aria-label="Did you know" data-nudge="did-you-know">
      <p><strong>Did you know:</strong> {suggestion.text}</p>
      <div className="signal-actions">
        <button type="button" onClick={() => { onShowMe(suggestion.target); }}>Show me</button>
        <button type="button" className="signal-quiet" onClick={() => { tips.dismiss(suggestionId(suggestion.flag)); setDone(true); }}>Dismiss</button>
      </div>
    </aside>
  );
}
