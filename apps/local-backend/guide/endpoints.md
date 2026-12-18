---
title: Mocks
summary: The routes your app calls, what each one sends back, and how often it was hit.
screen: [endpoints]
keywords: [route, endpoint, api, path, scenario, response, mock, hits, curl, header, example body, sign-in]
level: basics
questions: [How do I add a route?, How do I copy a route as cURL?]
---
# Work with mocks

Start the backend, then choose Mocks in the rail. Each row in Routes shows the method, path, hits and latest status; a route pinned to one scenario also shows that scenario. The Routes header counts routes, hits and pins, and names a linked OpenAPI file. Its ⋯ menu holds Import a file and Export, and + adds a route. ‹, or Control Command S, folds the list away.

Up and Down move through the routes; Enter moves to the detail, where Request, Responses and Try it sit beside the method and path. Right-click a route, or press Shift+F10, for Send, Duplicate, Copy URL, Copy as cURL and Delete. Delete offers Undo.

Request lists the path params, query, headers and body fields; a collection route takes its fields from the table, and Fields from opens it in Content. On a fixed response, edit the headers and the example body, then Save. Responses adds, edits and reorders the scenarios and the normal response. Try it sends a real request; in a narrow window its response is a tab. Checks lists requests that broke the linked OpenAPI file. GraphQL, WebSocket, server event and capture routes open on Query, Live or Captured.

With no routes yet, Import a file comes first: OpenAPI, Swagger, Postman, Mockoon, Insomnia, Bruno, HAR or cURL. Both it and New route open Add routes beside the list; pasting a cURL command in Mocks opens Paste cURL, already read. Editing actions depend on your access.

See Local backend security.
