---
title: Export the backend
summary: Save the endpoints as an OpenAPI document or a Postman collection, or the whole backend as an archive.
screen: [endpoints]
keywords: [export, postman, openapi, swagger, archive, backup, collection, download]
level: basics
questions: [How do I export OpenAPI?]
---
# Export the backend

Open Mocks, press ⋯ (More route actions) in the Routes header and pick an Export item from the menu. Each choice saves one file.

OpenAPI document is the same description that the backend serves at `/__docs/openapi.json`. Use it to generate a client, or give it to a team that writes the real API.

Postman collection has one request for each endpoint, in a folder for each tag. The backend's address is in the `baseUrl` variable, so the requests work as soon as the collection is imported while the backend runs. Put a sign-in token in the `token` variable for endpoints that need one. Each scenario is a saved example, and its request carries the `x-tempo-scenario` header that picks it. Endpoints with no example get one made from their schema.

Backend archive is the backup from Settings: definitions, data and media in one zip, without secrets or certificates. It takes the admin role on a team server.

From a terminal, `export <dir> --to openapi` or `--to postman` prints the file, and `--out <file>` writes it. `--base-url` sets the address in a Postman collection. The archive is `snapshot export <dir> <file.zip>`.
