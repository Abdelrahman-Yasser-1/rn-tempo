---
title: CORS errors from a web app
summary: Let a web app on another origin call the backend by turning on CORS headers.
screen: [connect, settings]
keywords: [cors, origin, browser, web, preflight, blocked, credentials, vite, next]
level: basics
questions: [How do I fix a CORS error?]
---
# When the browser blocks your web app

A web app on `http://localhost:5173` is a different origin from the backend. The browser only lets it read an answer that carries CORS headers. Without a CORS setting the backend sends none, so the browser blocks the call and shows a CORS error in its console. Native apps, curl and the Requests screen are not affected.

The quickest fix is in Connect. Under Snippet, pick Web (Vite) or Web (Next.js). The line under the snippet says whether CORS allows your dev server. If it does not, choose the Allow button beside it.

For other origins, open Settings and find Faults, CORS and sessions:

1. Turn on Send CORS headers.
2. In Allowed origins, type `*` for any origin, or a comma-separated list such as `http://localhost:5173`. An origin has no path.
3. Turn on Allow credentials only if the page sends cookies. Credentials need a list of origins, not `*`.
4. Max age (s) is how long the browser may cache a preflight answer.
5. Choose Save faults and CORS. It applies to the next request.

The `x-tempo-*` headers are allowed in a preflight by default. When the proxy forwards a request, the CORS headers still come from this backend's settings.

New presets except Mobile app allow `http://localhost:*` and `http://127.0.0.1:*`: any port on those exact hosts. Blocked preflights return 403 **CORS blocked**, naming `cors`, including when CORS is off. Add other origins explicitly.
