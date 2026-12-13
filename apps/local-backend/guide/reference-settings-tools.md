---
title: Backup, OpenAPI check and types
summary: Back up, restore or remove a backend, compare it with an OpenAPI file, save TypeScript types and find its folder.
screen: [settings]
keywords: [backup, restore, zip, openapi, contract, check, typescript, types, folder, remove]
level: advanced
questions: [How do I restore a backup?]
---
# Backend tools

The Backup section of Settings holds the tools for the whole backend.

**Export and restore.** Export backup… saves one zip with the definitions, the data and the media. It holds no passwords for the server and no certificates. Restore into new folder… asks for a backup and, in the desktop app, an empty folder, then opens the restored backend. Restoring never overwrites the current backend. The restored backend gets a new signing secret, so old tokens stop working.

**Check against an OpenAPI file.** Check against OpenAPI file… compares this backend with a contract you choose, such as an `openapi.json` from your real API. The result lists each endpoint that is missing from this backend, has a different method, or has responses that differ. Endpoints that exist only here are fine. Responses made by custom code can't be compared.

**TypeScript types.** Save TypeScript types… writes one file with a type for each collection, content type, request and response, for the app that calls this backend. Save it again after the backend changes.

**Folder.** Shows the backend's folder. In the desktop app, Open folder shows it in your file manager. In a browser, use Export backup to get its files.

**Remove this backend.** Remove… asks for the backend's name, then stops it and takes it off the list. Its folder and data stay, so you can open it again.

From a terminal, the same tools are the `snapshot`, `check` and `types` commands. See the Command line page.
