---
title: Public content locales
summary: Choose the language and direction of public content responses.
screen: [data]
keywords: [locale, language, content, rtl, fallback, Accept-Language]
level: advanced
---
# Public content locales

The public content API matches `?locale` without case sensitivity: exact tag first, then base language (`ar-EG` → `ar`, `es-419` → `es`). An unknown explicit locale returns 400.

Without that parameter, `Accept-Language` preferences are tried in descending quality order, then the default locale. For example, `ar-SA,en;q=0.5` prefers Arabic when configured.

Each entry includes its served `locale` and `dir` (`rtl` or `ltr`). Explicit scripts override language direction: `pa-Arab` is RTL and `ku-Latn` is LTR. Without a script, the language determines direction.

Empty localized fields fall back to the base language and then the default locale; `fallbackFields` names those fields. Nonlocalized entries always use the default locale and its direction.

The entry editor shows one tab per locale, wrapping onto more rows. After eight locales, More lists the rest, and the open locale always has a tab. The editor uses the same direction rule.
