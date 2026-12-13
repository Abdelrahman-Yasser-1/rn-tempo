---
title: Fail, then succeed
summary: Let a scenario hand over to another one after a few requests or a matching request.
screen: [endpoints]
keywords: [scenario, then, stateful, after, retry, fail, succeed, sequence]
level: advanced
questions: [How do I test a retry?]
---
# Fail a few times, then succeed

Some app code only shows its worth when a request fails and then works on the next try, such as a retry or a login that locks after two wrong passwords. Turn on Then for a scenario in a route's Responses, or add `then` in `backend.json`, and it hands over to another one.

`"flaky": { "status": 500, "then": { "after": 2 } }` answers 500 for two requests in a row, then the endpoint answers as usual. With `"then": { "when": [...] }` the scenario hands over after the first request that matches the conditions, and that request still gets the old answer. The conditions work like a scenario's own `when`. Add `"scenario": "name"` to choose what answers next, one of the endpoint's scenarios or a built-in, so one hand-over can lead to the next.

Select the scenario for the endpoint, or let its `when` conditions pick it. Once it hands over, the new answer wins over the selected scenario and over `when` matches. A request with the `x-tempo-scenario` header still gets the scenario it names and doesn't count.

The hand-over lasts until you select or clear the endpoint's scenario, a test session starts again, or `backend.json` changes. Requests that it answers show "then" in the request log.
