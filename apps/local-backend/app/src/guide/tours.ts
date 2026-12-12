import type { Area, Place } from '../yard/signalStore';

/** One step of a tour: the part it lights (a CSS selector), and what it is with one thing to try. */
export type TourStep = Readonly<{ target: string; title: string; text: string }>;
/**
 * A short coach-mark tour (X6, T17.J5). `pages` are the guide pages whose Show me runs it; `place`, `area` or `home`
 * say where it runs. Targets use the screens' own labels, so a tour needs no change to the screen; a step whose part
 * is not on screen shows its card in the middle instead.
 */
export type TourDef = Readonly<{ id: string; name: string; pages: readonly string[]; place?: Place; area?: Area; home?: true }>;

/** Where each tour runs (X6, T17.J5). The steps load with the tour itself (`tourSteps.ts`), off the first paint. */
export const TOURS: readonly TourDef[] = [
  { id: 'mocks', name: 'Mocks', pages: ['endpoints', 'stateful-scenarios'], place: 'mocks' },
  { id: 'runner', name: 'Requests', pages: ['requests'], place: 'runner' },
  { id: 'traffic', name: 'Traffic', pages: ['traffic'], place: 'traffic' },
  { id: 'devices', name: 'Devices', pages: ['devices', 'troubleshoot-https-trust'], home: true },
  { id: 'agents', name: 'AI agents', pages: ['ai-agents'], area: 'agents' },
];

export const tourFor = (page: string) => TOURS.find((tour) => tour.pages.includes(page));
export const tourById = (id: string) => TOURS.find((tour) => tour.id === id);
