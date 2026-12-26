# Translation status

English (`en`) is the source language. Arabic (`ar`) is maintained with the template. Spanish, German and French were machine-drafted and need a native speaker to review them before a release that ships those languages.

The new `account`, `auth.resetPassword`, `auth.register.legalNote`, `settings.support`, `common.legal`, `validation.username.taken` and `validation.email.taken` strings need review in Arabic, Spanish, German and French.
<!-- @tempo-feature:app-lock:start -->

The new `app-lock` strings need review in Arabic, Spanish, German and French.
<!-- @tempo-feature:app-lock:end -->
<!-- @tempo-feature:notification-center:start -->

The new `notifications` strings need review in Arabic, Spanish, German and French.
<!-- @tempo-feature:notification-center:end -->
<!-- @tempo-feature:help-center:start -->

The new `help` strings, and the help articles in `backend/backend.json`, need review in Arabic, Spanish, German and French.
<!-- @tempo-feature:help-center:end -->
<!-- @tempo-feature:app-icons:start -->

The new `settings.appIcon` strings need review in Arabic, Spanish, German and French.
<!-- @tempo-feature:app-icons:end -->
<!-- @tempo-feature:cms:start -->

The new `whats-new` strings, and the seed announcements (`welcome`, `release-notes` and `getting-started`) in `backend/backend.json`, need review in Arabic, Spanish, German and French.
<!-- @tempo-feature:cms:end -->

## Status per language

| Language | Code | Status          | Reviewer | Date |
| -------- | ---- | --------------- | -------- | ---- |
| English  | en   | source          |          |      |
| Arabic   | ar   | maintained      |          |      |
| Spanish  | es   | draft (machine) |          |      |
| German   | de   | draft (machine) |          |      |
| French   | fr   | draft (machine) |          |      |

## Signing off a language

1. A native speaker reads every file in `src/locales/<code>/` against `src/locales/en/` (tone, terminology, plural forms, text length in tight layouts such as buttons and tabs).
2. They fix wording directly in the JSON files. Keep `{{placeholders}}`, formatter options such as `{{count, number}}` and plural suffixes (`_one`, `_many`, `_other`) exactly as they are.
3. Run `yarn i18n:check` from `template/`. It must pass.
4. Change the language's Status to `reviewed`, write the reviewer's name and the date, and commit this file with the fixes.

When a feature adds or changes strings, update the new keys in every language and set the language back to `draft (machine)` until the new keys are reviewed.
