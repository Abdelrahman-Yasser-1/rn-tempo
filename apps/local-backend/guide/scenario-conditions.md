---
title: Scenario conditions
summary: Respond with a scenario when the request matches, without a header.
screen: [endpoints]
keywords: [scenario, condition, when, match, header, query, body, request, then, stateful]
level: advanced
---
# Pick a scenario from the request

A scenario normally runs when a request sends the `x-tempo-scenario` header or when it is selected for the endpoint. Add `when` to a scenario in `backend.json` and the backend also picks it when the request matches every condition in the list.

Each condition names a `part` of the request (`query`, `header`, `body` or `param`), a `name` and a `test`. Header names ignore case. For the body, the name is a JSON path such as `$.user.id` or `$.items[0].sku`. The tests are `equals`, `contains`, `present`, `missing` and `matches`, which takes a regular expression. `equals`, `contains` and `matches` need a `value`. A pattern is checked strictly so it can't slow the backend down: no more than 200 characters, no back-references or lookarounds, and no repeated group that repeats inside, such as `(a+)+`.

The order is fixed: the header first, then a hand-over (below), then the scenario selected for the endpoint, then the first scenario whose conditions all match, then the normal response. A scenario without `when` never matches by itself, and neither do the built-in scenarios.

To fail a few times and then succeed, add `then` to a scenario. `"then": { "after": 2 }` hands over after the scenario has answered two requests in a row, and `"then": { "when": [...] }` hands over after the first request that matches the conditions. Name the next scenario with `scenario`, or leave it out for the normal response. The hand-over lasts until you select or clear the endpoint's scenario, a test session starts again, or `backend.json` changes.

Each logged request records how its response was chosen: header, then, forced, when or normal. A request's `headers` and `example` describe what the endpoint expects and appear in the OpenAPI export. When a required header is missing, the `missingHeaders` setting decides: `log` responds as usual and notes it in the request log, and `reject` responds 400. Set it for the whole backend or for one endpoint.
