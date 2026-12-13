import { applyMdxPreset, defineConfig, defineDocs } from 'fumadocs-mdx/config';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { guideDir, guideFrontmatterSchema, remarkGuideHeadings } from './src/lib/mockyard-guide';

export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema,
    postprocess: {
      // Powers llms.txt, llms-full.txt and the per-page markdown routes.
      includeProcessedMarkdown: true,
    },
  },
  meta: {
    schema: metaSchema,
  },
});

// The Mockyard section (T17.J8): the app's guide pages, read in place from apps/local-backend/guide.
export const mockyardGuide = defineDocs({
  dir: guideDir,
  docs: {
    schema: guideFrontmatterSchema,
    files: ['*.md'],
    postprocess: {
      includeProcessedMarkdown: true,
    },
    mdxOptions: applyMdxPreset({
      remarkPlugins: (plugins) => [remarkGuideHeadings, ...plugins],
    }),
  },
  meta: {
    schema: metaSchema,
  },
});

export default defineConfig();
