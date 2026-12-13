---
title: Response settings
summary: Give every response one shape with a success wrapper, an error format, common headers and response templates.
screen: [settings]
keywords: [response, wrapper, envelope, error format, problem details, headers, template]
level: advanced
questions: [How do I wrap every response?]
---
# Responses

The Responses section in Settings sets the defaults for every endpoint, so each endpoint does not repeat them. An endpoint can set its own.

**Wrap every success response** puts each success body inside a wrapper you write in Success wrapper. The string `"{{body}}"` is replaced by the endpoint's body, so `{"data": "{{body}}"}` keeps arrays and objects as they are. Errors are not wrapped.

**Error format** sets the shape of errors the engine makes, such as validation (400), sign-in (401), not found (404), wrong method (405) and rate limits (429):

- Problem details (application/problem+json), the default.
- dummyjson style, with a `message` field.
- Custom template, where `{{status}}`, `{{message}}` and `{{errors}}` are filled in.

**Common headers** are added to every endpoint's responses. Headers set on an endpoint win.

**Response templates** are responses you reuse. Type a name in New template name and choose Add template. Delete removes one from the draft. A name starts with a letter and holds letters, digits, `-` and `_`. Each template has a Status, a body and headers. Use one as an endpoint or scenario body with `{ "template": "notFound", "with": { "message": "Gone" } }`, and `{{with.message}}` is filled in.

Changes wait in the save bar with the other settings. Save writes them, and they apply to the next request.

In an endpoint's form, Success wrapper under Answer shape can be Same as the backend, No wrapper, or a template.
