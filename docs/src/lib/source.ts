import { docs, mockyardGuide } from 'collections/server';
import { loader, type MetaData, type StaticSource } from 'fumadocs-core/source';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { docsContentRoute, docsImageRoute, docsRoute, gitConfig } from './shared';
import { guidePageId, guideSection, guideSectionPages } from './mockyard-guide';

type GuideFiles = ReturnType<typeof mockyardGuide.toFumadocsSource>['files'];
type GuidePageData = Extract<GuideFiles[number], { type: 'page' }>['data'];

/** The guide pages under `mockyard/`, plus a generated `meta.json` that groups them by level. */
function mockyardSource(): StaticSource<{ pageData: GuidePageData; metaData: MetaData }> {
  const pages = mockyardGuide
    .toFumadocsSource({ baseDir: guideSection })
    .files.filter((file): file is Extract<typeof file, { type: 'page' }> => file.type === 'page');
  const entries = pages.map((file) => ({ id: guidePageId(file.path), level: file.data.level }));
  const meta = {
    type: 'meta' as const,
    path: `${guideSection}/meta.json`,
    data: {
      title: 'Mockyard',
      description: 'Local backends, mocks and a request runner for any app. The same pages as the app’s Guide panel.',
      icon: 'container',
      pages: guideSectionPages(entries),
    },
  };
  return { files: [...pages, meta] };
}

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    mockyard: mockyardSource(),
  },
  {
    baseUrl: docsRoute,
    plugins: [lucideIconsPlugin()],
  },
);

type DocsPage = (typeof source)['$inferPage'];

export function getPageImage(page: DocsPage) {
  const segments = [...page.slugs, 'image.png'];

  return {
    segments,
    url: `${docsImageRoute}/${segments.join('/')}`,
  };
}

export function getPageMarkdownUrl(page: DocsPage) {
  const segments = [...page.slugs, 'content.md'];

  return {
    segments,
    url: `${docsContentRoute}/${segments.join('/')}`,
  };
}

/** The page's source file on GitHub: guide pages live in the app, not in `docs/content`. */
export function getPageGithubUrl(page: DocsPage) {
  const file =
    page.type === 'mockyard'
      ? `apps/local-backend/guide/${guidePageId(page.path)}.md`
      : `docs/content/docs/${page.path}`;
  return `https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/${file}`;
}

export async function getLLMText(page: DocsPage) {
  const processed = await page.data.getText('processed');

  return `# ${page.data.title} (${page.url})

${processed}`;
}
