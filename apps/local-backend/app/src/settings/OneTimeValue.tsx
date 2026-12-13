import { CopyButton } from '../ui/CopyButton';

/**
 * A link or key the server hands out once (Team, S7). It is copied now: the server keeps only a hash, so it cannot be
 * read again. I copied it takes it off the page.
 */
export function OneTimeValue({ title, value, note, onDone }: { title: string; value: string; note: string; onDone: () => void }) {
  return (
    <div className="settings-subform settings-once" role="group" aria-label={title}>
      <strong>{title}</strong>
      <p className="settings-note warn">{note}</p>
      <div className="settings-inline">
        <code className="settings-secret">{value}</code>
        <CopyButton text={value} />
        <button type="button" onClick={onDone}>
          I copied it
        </button>
      </div>
    </div>
  );
}
