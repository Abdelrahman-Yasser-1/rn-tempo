---
title: Mock some routes, proxy the rest
summary: Send requests that no endpoint answers on to your real API.
screen: [settings]
keywords: [proxy, forward, real api, passthrough, unmatched, target]
level: advanced
questions: [How do I mock some routes and proxy the rest?]
---
# Mock some routes and proxy the rest

When only part of your API is mocked, proxy mode sends everything else on to the real API, so your app keeps working while you mock one screen at a time.

Add `"proxy": { "target": "https://api.example.com" }` to `backend.json`. A request that no endpoint answers goes to the target with its whole path and query, so `/api/v1/orders?page=2` becomes `https://api.example.com/api/v1/orders?page=2`. That covers a path with no endpoint, and also a method that a mocked path doesn't have. Endpoints you mocked keep answering as before.

The request keeps its body and headers, including `Authorization` and cookies, apart from the backend's own `x-tempo-*` headers. The response comes back with the real status, headers and body. A compressed body is unpacked, and CORS headers come from this backend's settings, because your app talks to this backend. A redirect to the target's own address becomes a path on this backend, so your app stays on the proxy.

Set `"enabled": false` to turn the proxy off and keep the target. `timeoutMs` (default 30 seconds) sets how long to wait before the app gets a 504, and a target that can't be reached gives a 502. For a server on your own network with a self-signed certificate, set `"acceptAnyCertificate": true`. A team server ignores that and only calls public `https:` addresses.

Proxied requests show in the request log with a proxied mark. Changing the proxy takes the admin role on a team server.
