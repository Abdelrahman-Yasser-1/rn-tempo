import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { findNeighbour, flattenTree } from 'fumadocs-core/page-tree';
import { loader, type VirtualFile } from 'fumadocs-core/source';
import { expect, test } from 'vitest';

// Vitest cannot import collections/server. Build the tree without compiling MDX.
const root = 'content/docs';
const paths = readdirSync(root, { recursive: true, encoding: 'utf8' });
const pages = paths.filter((path) => path.endsWith('.mdx'));
const menus = paths
  .filter((path) => basename(path) === 'meta.json')
  .map((path) => ({
    path,
    type: 'meta' as const,
    data: JSON.parse(readFileSync(join(root, path), 'utf8')) as {
      title: string;
      pages: string[];
    },
  }));
const files: VirtualFile[] = [
  ...menus,
  ...pages.map((path) => ({
    type: 'page' as const,
    path,
    data: { title: path },
  })),
];
const source = loader({ baseUrl: '/docs', source: { files } });
const tree = source.pageTree;

test('AC-1: every page appears once at its file-based address', () => {
  const urls = pages
    .map((path) => '/docs/' + path.replace(/\.mdx$/, ''))
    .map((url) => url.replace(/\/index$/, ''));
  expect(
    flattenTree(tree.children)
      .map((page) => page.url)
      .sort(),
  ).toEqual(urls.sort());
  expect(
    source
      .getPages()
      .map((page) => page.url)
      .sort(),
  ).toEqual(urls);
});

test('AC-1: each folder links to its first page before its children', () => {
  for (const folder of tree.children) {
    if (folder.type !== 'folder') continue;
    const first = flattenTree(folder.children)[0];
    expect(folder.index, String(folder.name)).toBeDefined();
    expect(findNeighbour(tree, first.url).previous).toEqual(folder.index);
  }
});

test('AC-2: the top level follows the reading order', () => {
  expect(tree.children.map((node) => node.name)).toEqual([
    'index.mdx',
    'Start here',
    'Getting started',
    'Walkthrough',
    'Build your app',
    'Guides',
    'Features',
    'Recipes',
    'How it works',
    'Architecture',
    'Standards',
    'Architecture decisions',
    'Backend',
    'Local backend',
    'Server',
    'Tools',
    'CLI',
    'AI',
    'Project docs',
    'Upgrades',
  ]);
});

test('AC-2: every page has a menu in its folder', () => {
  const folders = new Set(menus.map((menu) => dirname(menu.path)));
  for (const page of pages) expect(folders.has(dirname(page)), page).toBe(true);
});

for (const { path, data } of menus) {
  test(`AC-2: ${path} names each page and folder explicitly`, () => {
    const dir = dirname(path);
    const folders = menus.map((menu) => dirname(menu.path)).filter((folder) => folder !== '.');
    const names = [...pages, ...folders]
      .filter((file) => dirname(file) === dir)
      .map((file) => basename(file, '.mdx'))
      .filter((name) => dir === '.' || name !== 'index');
    const labels = data.pages.filter((item) => /^---[A-Z].*---$/.test(item));
    expect(data.pages.filter((item) => !labels.includes(item)).sort()).toEqual(names.sort());
    if (names.length > 12 && dir !== 'cli') expect(labels.length).toBeGreaterThan(0);
  });
}
