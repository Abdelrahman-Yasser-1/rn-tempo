---
title: Mocks
summary: The routes your app calls, what each one sends back, and how often it was hit.
screen: [endpoints]
keywords: [route, endpoint, api, path, scenario, response, mock, hits, curl, header, example body, sign-in]
level: basics
questions: [How do I add a route?, How do I copy a route as cURL?]
---
# Work with mocks

Start the backend, then choose Mocks in the rail. The Routes list shows each route's method and path, how many requests it got since the backend started, and the status of the latest one. When an OpenAPI file was imported, the header names it as linked.

Press Up and Down to move through the routes; the selected one shows beside the list. Enter moves to its detail. Right-click a route, or press Shift+F10, for Send, Duplicate, Copy URL, Copy as cURL and Delete. Send opens Try it and sends the route. Delete removes it at once and offers Undo.

The route's Request view lists the path params from :name in the path, the query, the headers with Required and the body fields; a collection route takes its fields from the table, and Fields from opens it in Content. Needs sign-in adds a required Authorization header. On a fixed response, edit the headers and the example body that Copy as cURL sends, then Save. Responses adds, edits and reorders the scenarios and the normal response. Try it sends a real request. Checks lists requests that broke the linked OpenAPI file; Strict sends them 400. GraphQL routes offer Query; WebSocket and server event routes offer Live.

With no routes yet, Import a file comes first: an OpenAPI or Swagger file, a Postman, Mockoon, Insomnia or Bruno collection, a HAR file or cURL commands. New route defines one by hand. Editing actions depend on your access to the backend.
