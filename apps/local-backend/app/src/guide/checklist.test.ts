import { expect, it } from 'vitest';
import { builtChecklist, CHECKLIST } from './checklist';
import { guidePages } from './index';
import { USAGE_FLAGS } from './usage';

it('AC-8: J4 lists the four levels, links every item to a real guide page and uses each flag once', () => {
  expect(CHECKLIST.map((level) => level.name)).toEqual(['Basics', 'Testing', 'Observe and simulate', 'Power']);
  const ids = new Set(guidePages().map((page) => page.id));
  const items = CHECKLIST.flatMap((level) => level.items);
  for (const item of items) expect(ids.has(item.target.page), item.target.page).toBe(true);
  expect(items.map((item) => item.flag).sort()).toEqual([...USAGE_FLAGS].sort());
  expect(builtChecklist([{ name: 'Later', items: items.filter((item) => !item.built) }])).toEqual([]);
});
