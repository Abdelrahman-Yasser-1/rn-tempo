---
title: Faults, CORS and sessions
summary: Add rate limits, random failures, dropped connections and offline mode, and set CORS and the sign-in mode.
screen: [settings]
keywords: [faults, rate limit, "429", failure rate, dropped, offline, cors, session, cookie, csrf]
level: advanced
questions: [How do I make random requests fail?]
---
# Faults, CORS and sessions

This section in Settings makes the backend misbehave on purpose. In test mode all faults are off unless a request sends `x-tempo-test-faults: 1`. Random choices repeat for the same request number.

- **Rate limit**: more than Requests in Per seconds answers 429 with a `Retry-After` header. Counted by is Client address, Signed-in user or Everybody together.
- **Failure rate (%)** answers that share of requests with Failure status, 400 to 599 (500 by default).
- **Dropped connections (%)** breaks that share of connections in the middle of the answer.
- **Offline (refuse every connection)** closes each connection at once, as if there were no network.
- **Send CORS headers** with Allowed origins, Allow credentials and Max age (s). See the CORS errors from a web app page.

Choose Save faults and CORS. It applies to the next request. Under the form, a line counts the requests rate limited, failed, dropped and refused offline since the backend started.

An endpoint can set its own faults under Faults in its form. Each one it fills in replaces the backend's.

**Session mode** sets how sign-in works: Bearer tokens (default), HttpOnly session cookie, or Both. Choose Save session mode. Cookie sessions use SameSite=Lax. A browser page must send the CSRF token from the login in the `x-tempo-csrf` header, or come from an allowed origin.
