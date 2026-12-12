---
title: Traffic
summary: Inspect live requests, filter the list and read the engine log.
screen: [traffic]
keywords: [log, request, status, response, error, openapi, spec, invalid]
level: observe
questions: [How do I see what my app called?]
---
# See what reached the backend

Traffic lists requests received by the running backend, with the newest first. Each row shows the time, method, URL, status and duration in milliseconds. A status of closed means the connection ended without a response status.

Use Method, Status and Path contains to narrow the list. The status line shows whether the live connection is ready, how many requests are kept and how many match the current filters. If nothing appears, send a request from your app or use Try in Endpoints.

Select a request to open its detail view. It shows request headers, the request body and the response body, along with timing and any recorded scenario or network information. The engine hides passwords, tokens and similar fields before sending entries to this screen. Large bodies may be truncated.

A request that breaks your imported API spec is marked breaks spec, and its detail lists the wrong fields. The endpoint still answers, so your app keeps working. To answer 400 instead, set `"invalidRequests": "reject"` in `backend.json`.

Export JSON saves the requests matching the current filters. Clear empties the displayed request history. The Engine log below the list shows messages from the backend process and can help explain a startup or runtime problem.
