import { parseGuidePage, searchHits, searchPages, type GuideScreen } from './parser';
export { GUIDE_SCREENS, type GuideHit, type GuidePage, type GuideScreen } from './parser';

const sources = import.meta.glob<string>('../../../guide/*.md', { query: '?raw', import: 'default', eager: true });
const pages = Object.entries(sources).sort(([a], [b]) => a.localeCompare(b)).map(([path, source]) =>
  parseGuidePage(path.slice(path.lastIndexOf('/') + 1, -3), source));
export function guidePages() { return pages; }
/** The screen's introductory page: the page named after the screen, else the first page that lists it. */
export function pageFor(screen: GuideScreen) {
  return pages.find(page => page.id === screen) ?? pages.find(page => page.screens.includes(screen));
}
export function searchGuide(query: string) { return searchPages(pages, query); }
export function searchGuideHits(query: string) { return searchHits(pages, query); }
