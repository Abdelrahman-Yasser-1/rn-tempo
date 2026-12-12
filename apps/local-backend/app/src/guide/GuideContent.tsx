import { useState } from 'react';
import { Markdown } from '../ui/Markdown';
import { guidePages, searchGuideHits, type GuidePage } from './index';
import { useTips } from './Tip';
import './guide.css';

/** Search, the chosen page and its related pages, and the tip controls. Shared by the Guide panel and the Help sheet. */
export function GuideContent({ page, onChoose }: Readonly<{ page: GuidePage | undefined; onChoose: (id: string) => void }>) {
  const [query, setQuery] = useState('');
  const tips = useTips();
  const related = page ? guidePages().filter(entry => entry.id !== page.id && entry.keywords.some(keyword => page.keywords.includes(keyword))) : [];
  const choose = (id: string) => { onChoose(id); setQuery(''); };
  const hits = query.trim() ? searchGuideHits(query) : [];
  return <>
    <label className="guide-search"><span className="signal-sr-only">Search help</span><input type="search" placeholder="How do I…" value={query} onChange={event => { setQuery(event.target.value); }} /></label>
    <div className="guide-sheet-content">
      {query.trim() ? <section aria-label="Help results">
        <ul className="guide-pages">{hits.map(({ page: entry, question }) => <li key={entry.id}><button type="button" className="link" onClick={() => { choose(entry.id); }}>{question ?? entry.title}</button><p>{question ? entry.title : entry.summary}</p></li>)}</ul>
        {hits.length === 0 && <p role="status">No matching help pages. Try another word.</p>}
      </section> : page ? <>
        <h3>{page.title}</h3>
        <Markdown source={page.body} label={page.title} />
        {related.length > 0 && <section aria-label="Related"><h3>Related</h3><ul className="guide-pages">{related.map(entry => <li key={entry.id}><button type="button" className="link" onClick={() => { choose(entry.id); }}>{entry.title}</button></li>)}</ul></section>}
      </> : <p role="status">No help page is available for this screen.</p>}
    </div>
    <footer className="guide-footer">
      <button type="button" aria-pressed={tips.enabled} onClick={() => { tips.setEnabled(!tips.enabled); }}>Show tips</button>
      <button type="button" onClick={tips.reset}>Reset tips and tours</button>
      <span className="guide-offline">Works offline · {guidePages().length} pages</span>
    </footer>
  </>;
}
