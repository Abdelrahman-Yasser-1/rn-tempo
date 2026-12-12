---
title: Record real responses as mocks
summary: Turn what the proxy sent back into endpoints and scenarios.
screen: [settings]
keywords: [proxy, record, recording, capture, real api, scenarios]
level: advanced
questions: [How do I turn real responses into mocks?]
---
# Record real responses as mocks

When the proxy sends requests on to your real API, it can keep the responses so you can turn them into mocks instead of writing them by hand.

Add `"record": true` to the proxy in `backend.json` and use your app as usual. The backend keeps the newest response for each method, path and status it proxied, in memory, until you use or clear them.

When you turn the recordings into mocks, each new path becomes an endpoint that answers its usual success response. Its other statuses, like a 500 you happened to hit, become scenarios you can switch to. A path you've already mocked with a static endpoint gets the recordings as extra scenarios. A response that isn't JSON is listed but can't become a mock.

Recordings never keep headers that can carry a credential, like `Authorization`, cookies or anything named like a token or key. Values under secret-looking keys in the body are replaced with `[REDACTED]`. Check the body for anything else you don't want saved before you turn it into a mock.
