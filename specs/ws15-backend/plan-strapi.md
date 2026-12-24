# Strapi behind the API: plan of phase H2

**Goal:** A team can write content in Strapi. The app, and the description of the API, stay as they are.

**Spec:** `spec.md`, "Strapi option" and AC-B-13. Decisions that the spec leaves open are marked **(call)**.

## What a trial with Strapi 5.67.0 showed

| Question | Answer |
| --- | --- |
| Does it build and start without install scripts? | Yes, also the part that makes pictures smaller |
| Does a token written at the start work? | Yes. It reads (200), cannot write (403), and a new value replaces it (401 for the old one) |
| Can one request return all languages? | Yes, with `populate[localizations]`. Languages that are not published are left out |
| Can the token read drafts? | Yes, with `status=draft`. So the API always says `published` |
| Does the `id` stay the same? | No. Every Publish makes a new one |
| Does `publishedAt` stay the same? | No. It is the time of the last Publish |
| Is an entry without English in the list? | No |
| How long is a page at most? | 100. So the API uses the total, and does not ask for one more |
| Does "Replace media" change the address? | No. So a picture is kept for an hour, not for a year |

## Decisions

- One interface, `ContentSource`, with two versions. Both give rows to `localize` **(call)**.
- The types that the app may read are a list in the code **(call)**.
- Compose reads `compose.override.yaml` by itself, so choosing Strapi means giving `compose.strapi.yaml` that name **(call)**.
- 5.67.0 and not 5.68.0, which was younger than the 24 hours that Yarn waits.

## Steps

- [x] 1. Strapi project, image, Compose file, `yarn setup`
- [x] 2. Content source, cache and pictures in the API
- [x] 3. Portal: a link to Strapi in place of the content pages
- [x] 4. `docker/smoke.sh` writes in Strapi and reads like the app; own CI job with a scan
- [x] 5. New projects get no Strapi (the option `--cms strapi` is phase I)
- [x] 6. Docs, ADR-029
