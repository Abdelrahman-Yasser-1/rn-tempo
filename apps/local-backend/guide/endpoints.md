---
title: Mocks
summary: The routes your app calls, what each one sends back, and how often it was hit.
screen: [endpoints]
keywords: [route, endpoint, api, path, scenario, response, mock, hits, curl, header, example body, sign-in]
level: basics
questions: [How do I add a route?, How do I copy a route as cURL?]
---
# Work with mocks

Start the backend, then choose Mocks in the rail. The Routes list shows each route's method and path, its hits since the backend started, and the status of the latest one. A route pinned to one scenario shows that scenario and its status under its path, and the list header counts the pinned routes. The Routes header counts the routes and their hits, and names a linked OpenAPI file. The selected route's Request, Responses and Try it tabs sit beside its method and path.

Press Up and Down to move through the routes; the selected one shows beside the list. Enter moves to its detail. Right-click a route, or press Shift+F10, for Send, Duplicate, Copy URL, Copy as cURL and Delete. Send opens Try it and sends the route. Delete removes it at once and offers Undo.

Request lists the path params, query, headers with Required and body fields; a collection route takes its fields from the table, and Fields from opens it in Content. Needs sign-in adds a required Authorization header. On a fixed response, edit the headers and the example body that Copy as cURL sends, then Save. Responses adds, edits and reorders the scenarios and the normal response. Try it sends a real request. Checks lists requests that broke the linked OpenAPI file; Strict sends them 400. GraphQL, WebSocket, server event and capture routes open on Query, Live or Captured.

With no routes yet, Import a file comes first: OpenAPI, Swagger, Postman, Mockoon, Insomnia, Bruno, HAR or cURL. Later, Import a file and the Export items sit in the ⋯ menu of the Routes header, and + is New route, which starts from what the route should do. Both open Add routes beside the list, with Paste cURL; pasting a cURL command in Mocks opens it, already read. Editing actions depend on your access.

See Local backend security.
