---
title: Rotate through scenarios
summary: Answer each request with the next scenario in order, or a random one, to test retries, polling and flaky networks.
screen: [endpoints]
keywords: [rotation, sequential, random, scenario, retry, polling, flaky, reset, seed]
level: advanced
questions: [How do I make a route fail twice and then succeed?, How do I get a different response on every call?]
---
# Rotate through scenarios

A route can answer with a different scenario on each request. Set `rotation` on the route in `backend.json`:

- `matching` is the default. The first scenario whose conditions match answers, or the normal response when none does.
- `sequential` uses the route's own scenarios in the order you wrote them, one per request, and goes back to the first after the last.
- `random` picks one of them at random. Start the backend with `--seed <text>` and the same requests get the same picks.

Name the scenarios in the order you want to see them, such as `pending`, `pending` and `done` for a polling screen. A route with no scenarios ignores `rotation`.

The `x-tempo-scenario` header, a scenario you selected for the route and a hand-over from `then` still come first. Built-in scenarios never join the rotation.

The position lives in memory, so a restart begins again at the first scenario. To start again without restarting, send `POST /__admin/endpoints/<route id>/rotation/reset` with the admin token. The request log names the scenario each response used.

In the app, Responses has a Rotation control with Matching, Sequential and Random, and a Reset rotation button.
