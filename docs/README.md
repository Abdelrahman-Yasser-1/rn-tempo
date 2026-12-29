# RN Tempo Docs

The Fumadocs (Next.js 16) site for RN-TEMPO. It is a root Yarn workspace named `docs`.

## Develop

From the repo root:

```bash
yarn install
yarn workspace docs dev      # http://localhost:3000
yarn workspace docs build    # production build (fails on a missing code file or region)
yarn workspace docs test     # vitest
```

Content lives in `docs/content/docs`. Every folder has a `meta.json` (title, page order) and an `index.mdx`.

## Add a page

Add the `.mdx` file and list its name without the extension in the folder’s `meta.json`, under the right label.
The folder row opens `index.mdx`, so only the top level lists `index`.
Run `yarn test` in `docs/`. The menu test fails if a page is missing or listed twice.

## First page

`src/app/(home)/page.tsx`. Its lists and commands are in `src/lib/home.ts`, and a test checks each link, each command and each picture. The phone shows screenshots from `public/images/home/<screen>-<phone>-<look>.webp`, 640 px wide. Take them again when these screens change. Its modules come from the real code (`src/lib/modules.ts` reads the markers in `template/src/navigation/screensAboveTabs.ts`), so a change there changes the page. After the first release on npm, replace the first steps with `npx @rn-tempo/create-app`.

## Motion

`<Flow label="…" steps={[{ title, text }]} />` draws steps that happen one after the other. Use it where the order matters, with three to five steps and a few words each. The steps light up once, and all the words are always there.

Everything that moves is in `src/app/global.css` and `src/components/home/use-motion.ts`. It moves once or when a person asks, and stands still for a person who chose less motion in the system.

## Deploy on Vercel

The site is at <https://rn-tempo-docs.vercel.app>. The Vercel project `rn-tempo-docs` follows this repo: every merge to `main` updates the site after a few minutes. Branches get no preview, which saves the limits of the free plan.

The settings of the project:

- Root directory: `docs`, with source files outside of it included. `AnnotatedCode` reads real files from the repo (`template/`, `packages/`) at build time, and the build fails when a file or region is missing.
- Install command: `yarn install --immutable`. Build command: `yarn build`. Node 24.
- `ENABLE_EXPERIMENTAL_COREPACK=1`, so Vercel uses the Yarn version of `package.json`.

To change the address, add the domain to the Vercel project and deploy again. The site takes its address from there (`src/lib/site-url.ts`). Set `NEXT_PUBLIC_SITE_URL` only when it runs somewhere else.

CI (`.github/workflows/docs.yml`) builds the site on every PR that touches `docs/` or the code it quotes.
