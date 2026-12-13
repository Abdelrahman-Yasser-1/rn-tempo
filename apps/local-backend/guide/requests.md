---
title: Requests
summary: Build a request, send it from the engine and keep it as a file in the backend's folder.
screen: [requests]
keywords: [request, send, curl, collection, environment, variable, history, runner, postman, tests, checks]
level: testing
questions: [How do I send a request?]
---
# Send requests to any API

Requests sends HTTP from the engine, so CORS does not apply. Pick a method, type the URL and press Send, or Command (Control off a Mac) and Enter.

Write `{{name}}` to use a variable. Chips under the URL show each value in the active environment; a missing one is red. Local sets `baseUrl` to this backend's address. Manage environments edits the others; secrets stay masked.

Authorization writes a Bearer, Basic or API key header (or query parameter) into the request, so it shows under Headers. A `{{variable}}` keeps tokens out of saved files. 

Under Body, pick JSON, URL-encoded, Multipart, Raw or GraphQL, where Load schema lists operations and Ctrl+Space suggests fields.

Under Tests, add checks on the response and copy values into variables. They run after each send, and Put in keeps the copied values in the active environment. Settings covers redirects, timeouts and self-signed certificates.

The response shows its status, time, size and body as Pretty, Raw, Tree or Preview. In Tree, choose a value to copy its path. Save as mock keeps it as a scenario on that endpoint.

Paste a cURL command into the URL field to import it. Copy as cURL copies one out, and Code writes it in fetch, axios, Python, Swift, Kotlin or Dart. Save keeps the request as a file under `requests/` in the backend's folder, ready for git. History filters and restores the latest sends. A folder's view runs, renames, reorders, moves and duplicates its requests.
