---
title: Proxy errors
summary: Read the 502, 504 and 508 answers the backend gives when the real API behind the proxy fails.
screen: [traffic, settings]
keywords: [proxy, "502", "504", "508", bad gateway, timeout, tls, certificate, upstream, real api]
level: advanced
questions: [Why does the proxy answer 502?]
---
# When the proxy can't reach the real API

When no endpoint answers a request and the proxy is on, the backend calls the real API. If that call fails, your app gets an error status from the backend, not from the real API. Open Traffic and select the request: the response body's `message` says what went wrong.

- **502 Bad Gateway** with "could not get a response". The reason follows: the host refused the connection, the host could not be found, it could not be reached from this machine, or it closed the connection. Check the `target` in `backend.json` and that the real API is up.
- **502 with a TLS reason.** The real API's certificate is not trusted. For a server on your own network with a self-signed certificate, set `"acceptAnyCertificate": true` in the proxy. A team server ignores that.
- **502 for a large body.** The proxy does not pass on a response larger than 16 MB.
- **504 Gateway Timeout.** No answer came in time. Raise `timeoutMs` (30 seconds by default).
- **508 Loop Detected.** The target points back at this backend. Use the real API's address.

On a team server, the proxy only calls public `https:` addresses. Any other target fails with 502 and says why.

A 4xx or 5xx that the real API itself sent comes back unchanged. See the Mock some routes, proxy the rest page to set the proxy up.
