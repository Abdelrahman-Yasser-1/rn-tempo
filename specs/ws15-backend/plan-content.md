# Content in the portal: plan of phase H

**Goal:** An editor writes an announcement in several languages, checks it, publishes it now or later, and can go back to an older text.

**Spec:** `spec.md`, "CMS" and AC-B-10. Decisions that the spec leaves open are marked **(call)**.

Two pull requests: the API (`ws15/h-content-api`), then the pages (`ws15/h-content-portal`).

## How it works

- **Nothing reaches the app except through Publish (call).** Saving makes a new version, which only the portal shows. Publish copies the newest version to the entry, where the read API finds it. The read API's contract does not change.
- **Publish names a version.** If somebody saved after the preview, the answer is 409: nobody publishes a text they have not seen.
- **Going back (call)** makes a new version with the old text. It reaches the app with Publish, like every other version. Values that no longer fit the type are left out.
- **Unpublish** ends the entry in the app and clears its times. **Delete** is possible only for an entry that the app does not show.
- **Empty means "not translated".** Empty texts and empty languages are dropped on save, so English fills them. An empty title would make the app reject the entry.
- **The API says the state** (draft, scheduled, live, ended, and "has changes"), so nobody's computer clock decides it.
- **Two editors:** a save names the version it started from. If there is a newer one, the answer is 409 and nothing is lost.
- **A time to start** can be set only while the app does not show the entry. Otherwise the text that people see now would disappear until then. A time to end can always be set.
- **`publishedAt`** is the start, and stays the same when a correction is published. So a corrected entry does not jump to the top.
- **The slug** cannot change after the entry is made. Links in the app use it. It needs at least one letter, because the read API also accepts an id there.

## Content types

- They are rows, because admins define them. A migration adds `announcement` and `help-article`.
- Fields: `text`, `markdown`, `image`, `link`, `date`, `boolean`, `select`. "Rich text" is Markdown, because the app already shows it.
- A field keeps its name and kind for good. An admin can add and remove fields, and change the label, `required` and the options.
- **The fields that the app reads are protected.** `announcement` comes with the app, and removing `title` would break it on every phone.
- Values are checked against the kind when they are saved and when they are read. So a field that was removed and added again with another kind cannot serve an old value.
- `link` follows the app's rule (`http`, `https` or `mailto`). The app hides a button with any other address.
- A type can be deleted when it has no entries and no protected fields.
- `required` counts at Publish, and for English only: the other languages fall back to it.

## Images

- `POST /admin/media` takes the picture as base64 in JSON, up to 5 MB (call). One kind of request for every endpoint is worth the third in size. The larger limit counts for this endpoint only, and only after the permission check.
- Type, width and height come from the bytes. PNG, JPEG, WebP and GIF are allowed. SVG is not: it can contain scripts.
- The API serves them at `/api/v1/media/<random name>`, also when they are in a bucket (call). The bucket stays private, the portal's content policy stays strict, and the app needs one address.
- `MEDIA_URL=file:./.media` in development, `s3://bucket?endpoint=…&region=…` elsewhere.
- An entry stores the name of the image, not its address. Image addresses are built from the address the app used to ask, because an emulator and a phone reach the same API under different names.

## Tables

- `ContentType`: name, fields.
- `ContentEntry` gets `draft` (the newest values), `version` (their number), `publishedVersion` and `savedAt`. `values` stays the published copy.
- `ContentVersion`: entry, number, values, who, when.
- `Media`: name, type, width, height, who, when.

The migration adds the two types and gives existing entries their first version.

## Endpoints, all below `/admin`

| | Permission |
| --- | --- |
| `GET /content-types` | `content:read` |
| `POST /content-types`, `PUT` and `DELETE /content-types/:name` | `content-types:write` |
| `GET /content`, `GET /content/:id`, `GET /content/:id/versions` | `content:read` |
| `POST /content`, `PUT /content/:id`, `POST /content/:id/publish`, `/unpublish`, `/restore`, `DELETE /content/:id` | `content:write` |
| `POST /media` | `content:write` |

The audit log gets the entry, the version and which fields changed in which language. It does not repeat the texts, because the versions have them.

## Preview

The portal shows the entry the way the app does. It reads Markdown with a copy of the app's own reader; a test in this repository compares the two.

## Order

- [x] 1. Migration with the types and the first versions; seed through the same code
- [x] 2. Read API from the types
- [x] 3. Entries: save, publish, schedule, unpublish, go back, delete
- [x] 4. Types
- [x] 5. Images: folder, then bucket
- [x] 6. Compose volume, smoke test, docs, ADR
- [x] 7. Portal: list, editor with preview, publish, history
- [x] 8. Portal: types
- [x] 9. Browser pass, docs
