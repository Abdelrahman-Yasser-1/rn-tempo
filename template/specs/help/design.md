# Help center — design

Spec: [`spec.md`](spec.md)

## Screens & navigation

- `Help` in the Settings stack: a search field, then the questions in groups. Deep link: `settings/help`.
- `Contact` in the Settings stack: the form. Deep link: `settings/contact`. Settings opens it, and so does Help when nothing is found.

### The row "Contact support" with and without the module

The row is always there, and it always means "write to the team". Only the way changes:

|                       | Subtitle            | Pressing it                     |
| --------------------- | ------------------- | ------------------------------- |
| With `help-center`    | none                | Opens the contact form          |
| Without `help-center` | The support address | Opens a mail to `SUPPORT_EMAIL` |

One row, because two ways to do the same thing make people stop and choose. The form is better when it exists: it works on a phone without a mail account, and the team knows who writes. `useSupportMail` stays in the settings feature and does not know about the module. The module only replaces what the row does.

## Data/API

- `useCmsEntries('help-article')` with the fields `title` and `body`, both required, as in the server's content type. The search needs every article, so the screen loads all pages of 100 before it shows them.
- `POST /support/messages` `{topic, message}` gives `{success: true}`. 422 names a wrong field. 429 has `Retry-After` in seconds, which `ApiError.retryAfterSec` keeps.
- The local backend answers this with a handler and not with a table: a table has no limit for the length of a text, and the status for wrong fields can only be changed for the whole backend. It checks and answers, and keeps nothing.
- Mockrain allows no dash in the name of a content type, and the server wants one. The app says `help-article`, and the `tempo` adapter asks for `help_article` after a 404. The other way round would mean a new name on the server, in Strapi and in every database that has articles already.

### Groups come from the address of the article

The content type has no field for a group, and it is the same in the portal, in Strapi and in the local backend. The first word of the slug decides: `account-change-password` is in "Your account". The words are in `constants.ts`. A slug is the same in every language, so an article is in the same group everywhere. An article with another word, or without a slug, is under "Other questions", so none is lost.

## State

- The open answers and the search text are in the screen. They are gone when it closes.
- The message is in the form. It is not saved as a draft, because it can be personal.

## Flags

None.

## i18n namespaces

`help`. It also holds the texts of the module's validation and its row in Settings, so all of them go with the module.

## a11y

- A question is a button that says if it is open. Group names are headings.
- The number of answers is a live region on Android and is announced on iOS, once the person stops typing.
- Extra large text wraps, and nothing has a fixed height.

## Decisions

- **Several answers stay open.** Closing one above would move the question away from the finger that just opened it.
- **An answer is only drawn while it is open.** Reading Markdown for every closed answer would make typing in the search field slow.
- **All words must match.** "password email" finds answers about both. It is what people expect from adding a word: fewer results, not more.
- **The search runs in the phone.** It works for each CMS, needs no request, and finds words without their accents.
- **The person chooses the topic.** A preselected one would often be wrong, and the team sorts by it.
- **Sending never waits for a connection.** By default the request would wait and go out later without a word. Here it fails at once, and the text stays.

## Edge cases

- The connection is lost before the first load: the screen says it is offline, and loads by itself when the phone is online again.
- A new load fails, but older articles are there: they stay.
- The person leaves while the message is on its way: the app asks, because it may still fail. If they leave, it can still arrive.
- `Retry-After` is missing: the form says to try again later.
