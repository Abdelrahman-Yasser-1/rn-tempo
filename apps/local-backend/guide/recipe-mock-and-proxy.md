---
title: Mock a few routes in front of a real API
summary: Point your app at the backend, mock the routes you are working on and let the real API answer the others.
screen: [endpoints]
keywords: [proxy, real api, mock, passthrough, target, endpoints, recipe]
level: advanced
questions: [How do I mock one route and use the real API for the rest?]
---
# Mock a few routes in front of a real API

1. Open the backend's folder and add a proxy to `backend.json`, for example `"proxy": { "target": "https://api.example.com" }`. Save the file. The running backend picks up the change by itself.
2. Point your app at the backend. Open Connect in the toolbar and copy the address for the device your app runs on.
3. Use your app. Every request that no endpoint answers goes on to the real API, with its path, query, headers and body, and the real answer comes back. Traffic lists these requests too.
4. Open Mocks in the rail and choose Add endpoint. Use the same Method and Path as the real route, pick Fixed answer, and write the Status and JSON body you want. Choose Add endpoint.
5. Send the request again. Now your endpoint answers it, and every other route still reaches the real API.
6. To try errors or empty answers on that route, add scenarios to it. See the Show an error or empty state page.
7. When the real route is ready, delete your endpoint, or set `"enabled": false` on the proxy to stop proxying and keep the target.

The app has no screen for the proxy yet, so you edit `backend.json` for it. The Mock some routes, proxy the rest page lists every proxy setting, such as timeouts and self-signed certificates.
