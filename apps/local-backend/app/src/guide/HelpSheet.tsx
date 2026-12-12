import { useState } from 'react';
import { Markdown } from '../ui/Markdown';
import { Modal } from '../ui/Modal';
import { guidePages, pageFor, searchGuide, type GuideScreen } from './index';
import { useTips } from './Tip';
import './guide.css';
const TITLES: Record<GuideScreen, string> = { home: 'Home', endpoints: 'Endpoints', data: 'Data', requests: 'Requests', traffic: 'Traffic', settings: 'Settings', connect: 'Connect' };
export function HelpSheet({ screen, pageId, onClose }: Readonly<{ screen: GuideScreen; pageId?: string; onClose: () => void }>) {
  const [selected, setSelected] = useState(pageId);
  const [query, setQuery] = useState('');
  const tips = useTips();
  const page = guidePages().find(entry => entry.id === selected) ?? pageFor(screen);
  const related = page ? guidePages().filter(entry => entry.id !== page.id && entry.keywords.some(keyword => page.keywords.includes(keyword))) : [];
  const choose = (id: string) => { setSelected(id); setQuery(''); };
  return <Modal title={`Help: ${TITLES[screen]}`} onClose={onClose} sheet>
    <label className="guide-search"><span className="signal-sr-only">Search help</span><input type="search" placeholder="How do I…" value={query} onChange={event => { setQuery(event.target.value); }} /></label>
    <div className="guide-sheet-content">
      {query.trim() ? <section aria-label="Help results">
        <ul className="guide-pages">{searchGuide(query).map(entry => <li key={entry.id}><button type="button" className="link" onClick={() => { choose(entry.id); }}>{entry.title}</button><p>{entry.summary}</p></li>)}</ul>
        {searchGuide(query).length === 0 && <p role="status">No matching help pages. Try another word.</p>}
      </section> : page ? <>
        <h3>{page.title}</h3>
        <Markdown source={page.body} label={page.title} />
        {related.length > 0 && <section aria-label="Related"><h3>Related</h3><ul className="guide-pages">{related.map(entry => <li key={entry.id}><button type="button" className="link" onClick={() => { choose(entry.id); }}>{entry.title}</button></li>)}</ul></section>}
      </> : <p role="status">No help page is available for this screen.</p>}
    </div>
    <footer className="guide-footer"><button type="button" onClick={() => { tips.setEnabled(!tips.enabled); }}>{tips.enabled ? 'Hide tips' : 'Show tips'}</button><button type="button" onClick={tips.reset}>Reset tips</button></footer>
  </Modal>;
}
