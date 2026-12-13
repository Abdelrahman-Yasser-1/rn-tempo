---
title: Traffic
summary: Watch live requests, see who served each one, filter the list and read the server log.
screen: [traffic]
keywords: [log, request, status, response, error, openapi, spec, invalid, har, passthrough, inbox]
level: observe
questions: [How do I see what my app called?]
---
# See what reached the backend

Live requests lists every request the running backend received, newest first: time, method, path, status, how long it took and who served it. Served by reads Mock when the backend sent the response, Passthrough when it went to the proxy target, Captured when an inbox endpoint kept it, and No route when no endpoint matched. A status shows a dot for success and a triangle for an error; closed means the connection ended without a response.

The last-hour line counts requests per minute, with errors in red. Select a bar to show only that minute, and select it again to show every minute.

Narrow the list with the text filter (it looks in the path, the headers and the bodies), Served by and the status menu. Pause stops the list moving while you read and counts new requests on Resume. Clear empties the list, with Undo. Export HAR saves the shown requests as a HAR file.

Select a request to see its headers, both bodies, timing and the scenario that matched. The up and down arrows step through the list. The engine hides passwords, tokens and similar fields first.

A request that breaks your imported API spec is marked breaks spec. To send 400 instead, set `"invalidRequests": "reject"` in `backend.json`.

Server log, in the section list, shows the engine's own output.
