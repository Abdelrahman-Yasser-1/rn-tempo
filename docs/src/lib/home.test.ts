import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { footer } from './footer';
import { looks, phones, picture, screens, startSteps, whatIsBuilt } from './home';

const at = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

const opensPage = (href: string) =>
  existsSync(at(`content${href}.mdx`)) || existsSync(at(`content${href}/index.mdx`));

describe('the first page', () => {
  it('links to pages that exist', () => {
    const page = readFileSync(at('src/app/(home)/page.tsx'), 'utf8');
    const inPage = [...page.matchAll(/href="(\/docs[^"#]*)/g)].map((match) => match[1] ?? '');
    const inList = whatIsBuilt.flatMap((group) => group.items.map((item) => item.href));

    const layout = readFileSync(at('src/app/(home)/layout.tsx'), 'utf8');
    const inHeader = [...layout.matchAll(/url: '([^']+)'/g)].map((match) => match[1] ?? '');
    const inFooter = footer
      .flatMap((group) => group.items.map((item) => item.href))
      .filter((href) => href.startsWith('/'));

    expect(inPage.length).toBeGreaterThan(3);
    expect(inHeader.length).toBeGreaterThan(1);
    expect(
      [...inPage, ...inList, ...inHeader, ...inFooter].filter((href) => !opensPage(href)),
    ).toEqual([]);
  });

  it('has a picture for every choice of screen, phone and look', () => {
    const files = screens.flatMap((screen) =>
      phones.flatMap((phone) => looks.map((look) => picture(screen.id, phone.id, look.id))),
    );

    expect(new Set(files).size).toBe(screens.length * phones.length * looks.length);
    expect(files.filter((file) => !existsSync(at(`public${file}`)))).toEqual([]);
  });

  it('starts with the commands of the page about creating a project', () => {
    const guide = readFileSync(at('content/docs/getting-started/create-project.mdx'), 'utf8');
    const commands = startSteps.flatMap((step) => step.command.split('\n'));

    // The guide shows the run commands with CommandTabs, which adds "yarn" itself.
    const known = (command: string) =>
      guide.includes(command) || guide.includes(`yarn="${command.replace(/^yarn /, '')}"`);

    expect(
      commands.filter((command) => !/^(git clone|cd) /.test(command) && !known(command)),
    ).toEqual([]);
  });
});
