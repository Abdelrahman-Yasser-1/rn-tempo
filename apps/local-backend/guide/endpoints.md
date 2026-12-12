---
title: Endpoints
summary: The addresses your app calls, and what each one sends back.
screen: [endpoints]
keywords: [route, api, path, scenario, response]
level: basics
questions: [How do I add an endpoint?]
---
# Work with endpoints

Start the backend, then open Endpoints in the sidebar. Each row shows a method, path, endpoint type, sign-in requirement and description. The Scenario selector changes the active scenario for that endpoint when scenarios are available.

Choose Add endpoint to define a route, or Import API file to review an OpenAPI or Swagger file, a collection from Postman, Mockoon, Insomnia or Bruno, a HAR file or cURL commands before importing them. Edit changes an existing definition. Duplicate starts a copy; Delete asks for confirmation before removing the endpoint. Editing actions depend on your access to the backend.

Choose Try on an ordinary endpoint to send a request and inspect the response. GraphQL endpoints also offer Query. WebSocket and server-sent event endpoints offer Live. Some endpoint types have a Details action for their definitions.

Use Data to manage the records used by collection endpoints. Use Traffic to inspect requests received by the running backend. Changes to endpoint definitions are saved through the backend; keep the backend running while editing.
