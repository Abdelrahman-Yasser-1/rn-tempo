---
title: Mocks
summary: The routes your app calls, what each one sends back, and how often it was hit.
screen: [endpoints]
keywords: [route, endpoint, api, path, scenario, response, mock, hits, curl]
level: basics
questions: [How do I add a route?, How do I copy a route as cURL?]
---
# Work with mocks

Start the backend, then choose Mocks in the rail. The Routes list shows each route's method and path, how many requests it got since the backend started, and the status of the latest one. When an OpenAPI file was imported, the header names it as linked.

Press the Up and Down arrows to move through the routes; the selected one shows beside the list. Enter moves to its detail. Right-click a route, or press Shift+F10, for Send, Duplicate, Copy URL, Copy as cURL and Delete. Send runs Try it with the route's method and path. Delete removes the route at once and offers Undo for a few seconds.

The detail shows the kind of route, whether it needs sign-in, the request rules and documented responses from an imported file, the Scenario selector and Edit. Try it sends a real request and shows the response. GraphQL routes offer Query; WebSocket and server event routes offer Live.

With no routes yet, Import a file comes first: an OpenAPI or Swagger file, a Postman, Mockoon, Insomnia or Bruno collection, a HAR file or cURL commands. New route defines one by hand. Editing actions depend on your access to the backend.
