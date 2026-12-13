---
title: Scenario conditions
summary: Respond with a scenario when the request matches, without a header.
screen: [endpoints]
keywords: [scenario, condition, when, match, header, query, body, request]
level: advanced
questions: [How do I show an error state in my app?, How do I pick a response by header or query?]
---
# Pick a scenario from the request

A scenario normally runs when a request sends the `x-tempo-scenario` header or when it is selected for the endpoint. Add conditions under When the request… in a route's Responses and the backend picks it when the request matches every condition in the list.

Each condition names a `part` of the request (`query`, `header`, `body` or `param`), a `name` and a `test`. Header names ignore case. For the body, the name is a JSON path such as `$.user.id` or `$.items[0].sku`. The tests are `equals`, `contains`, `present`, `missing` and `matches`, which takes a regular expression. `equals`, `contains` and `matches` need a `value`. A pattern is checked strictly so it can't slow the backend down: no more than 200 characters, no back-references or lookarounds, and no repeated group that repeats inside, such as `(a+)+`.

The order is fixed: the header first, then the scenario selected for the endpoint, then the first scenario whose conditions all match, then the normal response. A scenario without `when` never matches by itself, and neither do the built-in scenarios.

Each logged request records how its response was chosen: header, then, forced, when or normal. See also "Fail, then succeed". A request's `headers` and `example` describe what the endpoint expects and appear in the OpenAPI export. When a required header is missing, the `missingHeaders` setting decides: `log` responds as usual and notes it in the request log, and `reject` responds 400. Set it for the whole backend or for one endpoint.
