# Help

## Purpose

Questions and answers inside the app, and a form to write to the team. Part of the optional `help-center` module, which needs the `cms` module.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `ContactScreen`: The form to write to the team.
- `HelpRow`: Row of Settings that opens the questions.
- `HelpScreen`: The questions in groups, with a search.

## Screens and routes

Routes of the Settings stack (`SettingsStackParamList`): `Help` with the deep link `settings/help`, and `Contact` with `settings/contact`.

## Data

`useArticles` loads every `help-article` of the content service (`services/cms`). The first word of the slug decides the group, see `NAMED_GROUPS` in `constants.ts`. The form sends `POST /support/messages`. Nothing is saved on the phone.

## Spec

[`specs/help/spec.md`](../../../specs/help/spec.md), with its [design](../../../specs/help/design.md) and [tasks](../../../specs/help/tasks.md).
