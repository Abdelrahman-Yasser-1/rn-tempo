---
title: Traffic
summary: Watch live requests, see who served each one, replay a request or save its response as a scenario.
screen: [traffic]
keywords: [log, request, status, response, error, openapi, spec, invalid, har, passthrough, inbox, replay, scenario]
level: observe
questions: [How do I see what my app called?]
---
# See what reached the backend

Live requests lists every request the running backend received, newest first. Served by reads Mock when the backend sent the response, Passthrough when it went to the proxy target, Captured when an inbox endpoint kept it, and No route when no endpoint matched. A status shows a dot for success and a triangle for an error; closed means the connection ended without a response.

The last-hour line counts requests and errors per minute. Select a bar to show only that minute.

Narrow the list with the text filter, Served by and the status menu. Pause stops the list moving while you read and counts new requests on Resume. Clear empties the list, with Undo. Export HAR saves the shown requests as a HAR file.

Select a request to open it beside the list: why that response was chosen, then Request, Response, Checks and Timing. Headers fold away behind Show. The arrows step through the list.

Replay sends the request again and selects the new row. Save as scenario keeps a response from one of your endpoints as a scenario of that endpoint. Open in Requests copies the request into a new tab of Requests. The engine hides passwords and tokens first, so a replay leaves hidden headers out.

Checks lists required headers left out and where a request breaks your imported API spec. To send 400 instead, set `"invalidRequests": "reject"` in `backend.json`.

Server log, in the section list, shows the engine's own output.
