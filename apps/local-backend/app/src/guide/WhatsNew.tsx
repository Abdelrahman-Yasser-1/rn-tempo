import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { readSeen, RELEASES, releasesToShow, saveSeen, type Release } from './discovery';

/** "What's new" after an update (A8, T17.J6): once per version, newest first, each item linking to its guide page. */
export function WhatsNew({ releases = RELEASES, onGuide }: Readonly<{ releases?: readonly Release[]; onGuide: (page: string) => void }>) {
  const [shown, setShown] = useState(() => {
    const seen = readSeen();
    const show = releasesToShow(releases, seen);
    if (show.length === 0 && seen !== (releases[0]?.version ?? '')) saveSeen(releases);
    return show;
  });
  const newest = shown[0];
  if (newest === undefined) return null;
  const close = () => { saveSeen(releases); setShown([]); };
  return (
    <Modal title={`What's new in ${newest.version}`} onClose={close}>
      {shown.map((release) => (
        <section key={release.version} aria-label={release.version}>
          {shown.length > 1 && <h3>{release.version}</h3>}
          <ul className="guide-whats-new">
            {release.items.map(({ title, text, page }) => (
              <li key={title}>
                <strong>{title}</strong>
                <span>{text}</span>
                {page !== undefined && (
                  <button type="button" className="link" aria-label={`Learn more: ${title}`} onClick={() => { close(); onGuide(page); }}>
                    Learn more
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="signal-actions">
        <button type="button" className="primary" onClick={close}>Close</button>
      </div>
    </Modal>
  );
}
