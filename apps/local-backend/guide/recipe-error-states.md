---
title: Show an error or empty state
summary: Make one endpoint answer with an error or an empty list so you can see how your app handles it.
screen: [endpoints]
keywords: [scenario, error, empty, empty state, "404", "500", notFound, serverError, recipe]
level: testing
questions: [How do I show an empty state in my app?, How do I make an endpoint fail?]
---
# Show an error or empty state

Each endpoint can switch to a scenario: a canned answer such as an error or an empty list. Your app keeps calling the same address.

1. Start the backend and open Mocks in the rail.
2. For a quick error, use the Scenario selector on the endpoint's row. Every endpoint has the built-in scenarios `notFound`, `unauthorized`, `forbidden`, `rateLimited`, `serverError`, `unavailable` and `slow`, which waits 3 seconds.
3. For an empty state, choose Edit on the row. Under Scenarios, choose Add scenario.
4. Type a Name such as `empty`, leave Status at 200 and write the body your app expects, such as `[]` or `{ "items": [] }`. A scenario can also hold an error body, such as a 422 with a message. Choose Save endpoint.
5. Pick `empty` in the Scenario selector. The next request gets that answer.
6. Reload the screen in your app and check what it shows.
7. Pick Normal answer to go back.

To pick a scenario for one request only, send the header `x-tempo-scenario` with its name, for example from a test. The header wins over the selector.

To pick a scenario from the request itself, such as a query value, see the Scenario conditions page. To fail a few times and then succeed, see the Fail, then succeed page.
