# Component preview

## Purpose

Shows every component of the app with its examples, in one theme, in all themes or in all languages. For developers: development builds only, from the debug menu. Part of the optional `storybook` module.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `PreviewTile`: One example with a language and a theme of its own. Storybook uses it too.
- `ComponentListScreen`: All components by feature, with a search.
- `ComponentPreviewScreen`: The examples of one component.

## Screens and routes

Routes of the root stack (`RootStackParamList`), in the `Debug` group: `ComponentList` with the deep link `debug/components`, and `ComponentPreview` with `debug/components/preview?path=<story file>`. A production build has neither.

## Data

The examples are the `*.stories.tsx` files of the app. Metro finds them (`utils/storyFiles.ts`), so there is no list to update. `utils/storyReader.ts` reads the `args`, the `render` and `parameters.layout` of a story, without Storybook. Nothing is saved.

## Spec

[`specs/ws20-component-preview/spec.md`](../../../../specs/ws20-component-preview/spec.md) of the template repo.
