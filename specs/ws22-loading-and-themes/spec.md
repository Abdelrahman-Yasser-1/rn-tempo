---
status: approved
owner: implementer, reviewed by the integrator
created: 2026-12-29
plan: ../PLAN.md
---

# WS22: Loading, failure, pictures and themes

## Problem

The owner asked for four things after WS21: better loading and failure of pictures, careful handling of everything that loads or can fail, better colours and names for the three extra themes, and a way to change or add themes from the server.

A review of every query, change and picture found:

- A list threw away its rows when a refresh or the next page failed.
- Without a connection every form waited forever, the sign-in too, and the change went out later unnoticed.
- A search without a connection showed the rows of the search before it.
- "Best rated" on Home disappeared without a word when it failed, and shimmered forever without a connection.
- The categories pushed the list down when they arrived, and nothing showed that a search was running.
- "Use my location" could spin forever.
- Pictures on a coloured ground showed nothing while they loaded, and nobody could load a failed one again.

## Decisions (owner, 2026-12-29)

1. The default theme keeps its colours. The three others get new colours and better names that are easy in every language.
2. Themes from the server can change an existing theme or add a new one. This is optional: an app can stay local.

## Decided defaults (implementer; the owner may change them)

| Question | Answer | Why |
| --- | --- | --- |
| What happens to what a person is reading when a refresh fails? | It stays, and a toast says that the refresh failed | Old content is better than none |
| Does a list ask again by itself for a page that failed? | No. A row at the end has "Try again" | The end stays in sight, so it would ask forever |
| A change without a connection? | It fails at once and keeps what was typed | A change that goes out later surprises people |
| Who may load a failed picture again? | The app, when the connection is back. A person, where the picture is the content | A button inside a row that is a button does not work with a screen reader |
| The names of the launcher icons inside the native projects? | They stay | On Android an icon that disappears in an update can take the app off the launcher |
| Where do themes from the server come from? | An optional field of `GET /app-config` | The app asks for it at the start anyway |

## Acceptance criteria

- **AC-1** Rows on the screen stay when loading them again fails. A failed pull to refresh says so, also without a connection.
- **AC-2** A next page that fails, or waits for a connection, leaves the rows and shows "Try again" under them. The list does not ask again by itself.
- **AC-3** A change without a connection fails at once and is never sent later by itself.
- **AC-4** Nothing shimmers or spins forever: without a connection a screen says so.
- **AC-18** The app starts without a connection. It uses the defaults of the configuration, and asks again when it can.
- **AC-5** "Best rated" on Home says when it cannot load, and can try again.
- **AC-6** What arrives late has its place from the start. The list of items does not jump.
- **AC-7** A running search shows that it runs. Without a connection the rows of another search are not shown as its result.
- **AC-8** Looking for the position of the phone ends after 15 seconds.
- **AC-9** A picture shows that it loads, also on a coloured ground, and appears softly. With reduced motion it appears at once. Rows of a list stay at 60 frames.
- **AC-10** A picture that failed shows that, in a size that fits, says so to a screen reader, and loads again when the connection is back. An empty address asks for nothing.
- **AC-11** Each extra theme has its own ink, accent and dark card. The page and what lies on it stay the same in all of them. All pairs pass 4.5:1.
- **AC-17** Gradients are in three places: the hero, the ground of a picture, and behind the floating tab bar. They mirror in Arabic, and text on them passes 4.5:1.
- **AC-12** A stored name of an old theme becomes the default without an error.
- **AC-13** A theme of the server changes a theme or adds one, in light and dark, with a name for each language.
- **AC-14** A wrong theme is left out alone. It never costs the rest of the configuration.
- **AC-15** Themes of the server work at the next start without a connection and without a flash. Only an answer of the server takes one away. Who had chosen it gets the default.
- **AC-16** Without the module, or when the server sends no themes, nothing changes.

For AC-13 to AC-16, `PUT /admin/themes` requires `config:write`, replaces up to eight unique entries atomically and records the change in the audit log. The app examines the first eight entries, with the last structurally valid occurrence of each id winning. Names require English, have 1–40 characters after trimming and exclude bidirectional controls and zero-width spaces. The app checks both modes, including selected country dial codes, pressed button labels and the logo spark at both gradient stops. The saved id survives a fallback to default, so it works again if the theme returns before another selection.

## Contracts

- **C6** (phase C): the names of the palettes, and `primary`, `hero` and their pairs differ for each palette. An ADR says why.
- **C13** (phase D): `GET /app-config` may have `themes`. An ADR has the shape.

## Out of scope

- Texts from the server. The app has none today; the owner is asked.
