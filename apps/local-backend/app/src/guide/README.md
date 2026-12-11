# Guide kit

The Help sheet is the app's contextual guide. It uses local Markdown and works
without a docs site. `index.ts` eagerly imports `apps/local-backend/guide/*.md`
as raw text in Vite. No network request or Markdown dependency is needed.

## Add a page

Create a Markdown file in `apps/local-backend/guide/`. Its filename without `.md`
is its page id. Keep ids unique and stable. Start with this front matter:

```md
---
title: Endpoints
summary: The addresses your app calls, and what each one sends back.
screen: [endpoints]
keywords: [route, api, path, scenario, response]
level: basics
---
```

- `title`: sentence case, also shown in search results.
- `summary`: one plain sentence that makes sense without opening the page.
- `screen`: one or more of `home`, `endpoints`, `data`, `traffic`, `settings`, `connect`.
- `keywords`: related terms used by search and the Related list.
- `level`: `basics`, `testing`, `observe` or `advanced`.

The built-in parser supports single-line strings and inline comma-separated lists,
including simple quoted values and trailing comments. It is deliberately not a
full YAML parser. Missing fields, repeated fields, invalid screens and invalid
levels fail loading. Write 80–250 words about working UI; use the Markdown subset
supported by `ui/Markdown.tsx`. Never describe planned controls as available.

`guidePages()` returns the index, `pageFor(screen)` the first matching page in
filename order, and `searchGuide(query)` ranked results. Keep the introductory
page before task pages in that order. Search shares command matching: title
prefix, title substring, then ordered characters across title and page text.
Guide results follow ranked actions in the palette.

Use `<HelpLink page="endpoints">Learn more</HelpLink>` to open a page, or
`<HelpIcon text="A route is an address." page="endpoints" />` for a popover
with an optional Learn more action. `Hint` delegates to HelpIcon so existing
labels work unchanged. The help trigger uses an accessible button role to avoid
stealing an implicit form label from its input. Popovers stay inside their
owning dialog's focus boundary. The shell supplies `GuideContext` and renders
HelpSheet. Help opened from Connect stays nested so Escape returns to Connect.

## Add a tip

Place `<Tip id="stable-feature-tip" screen="endpoints">One accurate sentence.</Tip>`
near the relevant content. Use a stable, unique id; changing it shows the tip again.
C6 contains exactly two tips: Home selection and Endpoints actions.

Dismissals use `mockyard.tips.dismissed` (a JSON list of ids). The
`mockyard.tips.enabled` preference defaults to on. Storage reads and writes are
caught; controls still work in the current window when storage is blocked.
The Help footer toggles tips and resets dismissals. Reset keeps the enabled
preference; choose Show tips if tips are hidden. Updates reach mounted tips
immediately and storage events keep other windows in sync.

Run `corepack yarn test` in the app. `content.test.ts` validates metadata,
coverage, ids, word counts and literal HelpLink/HelpIcon references throughout
`src/**/*.tsx`. Component and shell tests cover popover, persistence, focus,
Help search and palette navigation. Only T17.C6 is complete; J1 remains open.
