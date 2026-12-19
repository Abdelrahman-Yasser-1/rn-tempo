import { builtChecklist, type ShowTarget } from './checklist';
import './guide.css';
import type { UsageFlag } from './usage';

/** The Get started checklist on Home (T17.J4). Items tick from real use; "Show me" opens the place and its guide page. */
export function GetStarted({ used, onShowMe }: Readonly<{ used: ReadonlySet<UsageFlag>; onShowMe: (target: ShowTarget) => void }>) {
  const levels = builtChecklist();
  const items = levels.flatMap((level) => level.items);
  const done = items.filter((item) => used.has(item.flag)).length;
  return (
    <section aria-labelledby="signal-started" data-nudge="get-started">
      <div className="signal-section-heading">
        <h2 id="signal-started">Get started</h2>
        <span className="signal-muted">{done} of {items.length} done</span>
        <progress value={done} max={items.length} aria-label="Get started progress" />
      </div>
      {levels.map((level, index) => (
        <div key={level.name} className="guide-level">
          <h3 id={`started-level-${String(index)}`}>{level.name}</h3>
          <ul className="signal-checklist" aria-labelledby={`started-level-${String(index)}`}>
            {level.items.map((item) => (
              <li key={item.flag}>
                <span aria-hidden="true">{used.has(item.flag) ? '✓' : '○'}</span>
                <span>{item.label}</span>
                <span className="sr-only">{used.has(item.flag) ? 'Done' : 'Not done yet'}</span>
                <button type="button" className="signal-quiet" aria-label={`Show me: ${item.label}`} onClick={() => { onShowMe(item.target); }}>
                  Show me
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
