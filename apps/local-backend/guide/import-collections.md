---
title: Import a collection
summary: Make endpoints from a Postman, Insomnia or Bruno collection, a Mockoon environment, a HAR file or cURL commands.
screen: [endpoints]
keywords: [import, postman, insomnia, bruno, mockoon, har, curl, collection]
level: basics
questions: [How do I import a Postman collection?]
---
# Import a collection

Import a file, in Mocks, reads more than OpenAPI. Choose the file and the preview says what kind it found:

- **Postman:** a collection exported as v2.0 or v2.1. Folders become tags, and each saved example becomes a scenario.
- **Mockoon:** an environment file. Each response becomes a scenario with its headers and latency, and the endpoint prefix becomes the base path.
- **Insomnia:** a v4 export (JSON or YAML) or a v5 collection (YAML).
- **Bruno:** export the collection as JSON first. A single .bru file can't be read.
- **HAR:** what a browser's network panel saves. Only requests that answered JSON are kept, and each status becomes a scenario. Numbers and ids in paths become parameters, so /users/1 and /users/2 make one endpoint. Request headers and cookies are never kept.
- **cURL:** a text file with one or more commands, or commands pasted on Paste cURL.

The first 2xx response answers by default. A request with no saved response answers 200 with an empty object, so edit it after the import. The warnings list what was skipped, such as scripts, Mockoon rules and HEAD requests.
