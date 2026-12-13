// Screenshots for the guide's task recipes (T17.J7), taken by `screenshots.mjs --guide <dir>`.
//
// Each recipe page in apps/local-backend/guide/recipe-*.md gets one light screenshot of the place where its work
// happens, scrolled to the part the steps use. The files are named after the page id (`recipe-error-states.png`), and
// `guide-shots.json` lists them with the page id and what the shot shows. The app does not show these pictures; the
// docs site built from guide/ (J8) does. Because they are retaken from the web build, they stay current.

/**
 * Where each recipe's shot is taken. `open` is a rail place, a drill-down on the backend's Home card, or Connect from
 * the toolbar. `section` is a heading on that screen to scroll to.
 */
export const RECIPE_SHOTS = [
  {
    id: 'recipe-error-states',
    open: { rail: 'Mocks' },
    shows: 'Mocks, with each endpoint and its Scenario selector',
  },
  {
    id: 'recipe-offline-slow',
    open: { card: 'Settings' },
    section: 'Network',
    shows: 'Settings, the Network section',
  },
  {
    id: 'recipe-test-user',
    open: { rail: 'Requests' },
    shows: 'Requests, with the saved requests',
  },
  {
    id: 'recipe-chain-requests',
    open: { rail: 'Requests' },
    shows: 'Requests, with the saved requests and environments',
  },
  {
    id: 'recipe-collection-ci',
    open: { rail: 'Requests' },
    shows: 'Requests, where Run starts a collection run',
  },
  {
    id: 'recipe-mock-and-proxy',
    open: { rail: 'Mocks' },
    shows: 'Mocks, where you add the endpoints to mock',
  },
  {
    id: 'recipe-ai-agents',
    open: { rail: 'Agents' },
    shows: 'Agents, with the access switch and setup buttons',
  },
  {
    id: 'recipe-share-with-qa',
    open: { connect: true },
    shows: 'Connect, with the Phone on Wi-Fi address',
  },
  {
    id: 'recipe-https-device',
    open: { card: 'Settings' },
    section: 'Certificates',
    shows: 'Settings, the Certificates section',
  },
];

/**
 * Takes each recipe's shot with the walk's helpers. A shot that cannot be taken is logged and left out.
 * @param {{ page: import('playwright').Page, out: string, step: Function, goHome: Function, rail: Function,
 *   card: Function, heading: Function }} walk
 * @returns {Promise<Array<{ id: string, file: string, shows: string }>>}
 */
export async function shootRecipes({ page, out, step, goHome, rail, card, heading }) {
  const { join } = await import('node:path');
  const taken = [];
  for (const shot of RECIPE_SHOTS) {
    await step(`guide ${shot.id}`, async () => {
      await goHome(page);
      if (shot.open.card) {
        await card(page)
          .getByRole('button', { name: shot.open.card, exact: true })
          .click({ timeout: 15_000 });
        await heading(page, shot.open.card);
      } else if (shot.open.rail) {
        await rail(page, shot.open.rail).click({ timeout: 15_000 });
        await heading(page, shot.open.rail);
      } else {
        await rail(page, 'Mocks').click({ timeout: 15_000 });
        await heading(page, 'Mocks');
        await page
          .getByRole('button', { name: 'Connect', exact: true })
          .first()
          .click({ timeout: 15_000 });
        await page.getByRole('dialog').waitFor({ timeout: 15_000 });
      }
      if (shot.section) {
        await page
          .getByRole('heading', { name: shot.section, exact: true })
          .first()
          .scrollIntoViewIfNeeded({ timeout: 15_000 });
      }
      await page.waitForTimeout(600);
      const file = `${shot.id}.png`;
      await page.screenshot({ path: join(out, file) });
      if (shot.open.connect) await page.keyboard.press('Escape');
      taken.push({ id: shot.id, file, shows: shot.shows });
      console.log(`saved guide/${file}`);
    });
  }
  return taken;
}
