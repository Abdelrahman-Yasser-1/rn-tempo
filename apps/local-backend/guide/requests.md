---
title: Requests
summary: Build a request, send it from the engine and keep it as a file in the backend's folder.
screen: [requests]
keywords: [request, send, curl, collection, environment, variable, history, runner, postman, tests, checks]
level: testing
---
# Send requests to any API

Requests sends HTTP requests from the engine, so CORS does not apply. Pick a method, type the URL and press Send, or Command (Control off a Mac) and Enter.

Write `{{name}}` to use a variable. The chips under the URL say what each one stands for in the active environment, and a missing one shows in red. Local sets `baseUrl` to this backend's address. Manage environments edits the others, and a secret stays masked.

Authorization writes a Bearer, Basic or API key header (or query parameter) into the request, so it shows under Headers. Use a `{{variable}}` to keep a token out of the saved file. 

Under Body, pick JSON, URL-encoded, Multipart, Raw or GraphQL. For GraphQL, Load schema lists the server's operations.

Under Tests, add checks on the response and copy values into variables. They run after each send, and Put in keeps the copied values in the active environment. Settings covers redirects, the timeout and self-signed certificates.

The response shows its status, time, size and body as Pretty, Raw, Tree or Preview. In Tree, choose a value to copy its path. Save as mock keeps it as a scenario of the endpoint that answered.

Paste a cURL command into the URL field to turn it into a request, and Copy as cURL copies one out. Save keeps the request as a file under `requests/` in the backend's folder, so it can be reviewed in git. History lists the latest sends.
