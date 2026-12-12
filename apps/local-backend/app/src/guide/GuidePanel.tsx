import { useEffect, useId, useRef } from 'react';
import { shortcutLabel, type Shortcut } from '../commands/registry';
import { GuideContent } from './GuideContent';
import { SCREEN_TITLES } from './HelpSheet';
import { guidePages, pageFor, type GuideScreen } from './index';
import { tourFor } from './tours';
import './guide.css';

/**
 * The Guide panel (A6, T17.J1): beside the screen, never over it. It shows the page for the screen the user is on
 * and follows them as they move, until they pick another page for that screen. Esc closes it and gives focus back.
 */
export function GuidePanel({ screen, pageId, shortcut, onChoose, onClose, onTour }: Readonly<{
  screen: GuideScreen;
  /** A page the user picked on this screen; otherwise the screen's own page shows. */
  pageId?: string;
  shortcut?: Shortcut;
  onChoose: (id: string) => void;
  onClose: () => void;
  /** Starts the tour of the page shown, when it has one (J5). */
  onTour?: (id: string) => void;
}>) {
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const page = guidePages().find(entry => entry.id === pageId) ?? pageFor(screen);
  const tour = page && tourFor(page.id);
  useEffect(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
  }, []);
  const close = () => {
    const back = opener.current;
    onClose();
    if (back?.isConnected) back.focus();
  };
  return <aside ref={panel} className="guide-panel" aria-labelledby={titleId} data-screen={screen}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }}>
    <header className="guide-panel-header">
      <h2 id={titleId}>Guide</h2>
      <span className="signal-muted">{SCREEN_TITLES[screen]}</span>
      {shortcut && <kbd>{shortcutLabel(shortcut)}</kbd>}
      <button type="button" className="signal-quiet" aria-label="Close the guide" onClick={close}>✕</button>
    </header>
    {tour && onTour && <button type="button" className="guide-show-me" aria-label={`Show me: the ${tour.name} tour`} onClick={() => { onTour(tour.id); }}>Show me</button>}
    <GuideContent page={page} onChoose={onChoose} />
  </aside>;
}
