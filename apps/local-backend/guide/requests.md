---
title: Requests
summary: Build a request, send it from the engine and keep it as a file in the backend's folder.
screen: [requests]
keywords: [request, send, curl, collection, environment, variable, history, runner, postman]
level: testing
---
# Send requests to any API

Requests sends HTTP requests from this backend's engine, not from the window, so CORS does not apply. Pick a method, type the URL and press Send, or Command and Enter on a Mac (Control and Enter elsewhere). The response shows its status, time and size, then the body, the headers and where the time went.

Write `{{name}}` to use a variable. The chips under the URL say what each one stands for in the active environment, and a missing one shows in red. The built-in Local environment sets `baseUrl` to this backend's address. Pick another environment in the list on the left.

Under Body, pick JSON, URL-encoded, Multipart, Raw or GraphQL. Switching keeps the fields where it can. For GraphQL, Load schema lists the server's types and operations.

Paste a cURL command into the URL field to turn it into a request. Save keeps the request as a file under `requests/` in the backend's folder, so it can be reviewed in git. History lists the latest sends; choose one to open it again.
