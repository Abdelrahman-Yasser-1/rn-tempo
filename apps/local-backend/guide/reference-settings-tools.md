---
title: Backup, OpenAPI check and types
summary: Back up or restore a backend, compare it with an OpenAPI file, save TypeScript types and find its folder.
screen: [settings]
keywords: [backup, restore, zip, openapi, contract, check, typescript, types, folder]
level: advanced
questions: [How do I restore a backup?]
---
# Backend tools

The last sections of Settings are tools for the whole backend.

**Backup.** Export backup… saves one zip with the definitions, the data and the media. It holds no passwords for the server and no certificates. Restore into new folder… asks for a backup and, in the desktop app, an empty folder, then opens the restored backend. Restoring never overwrites the current backend. The restored backend gets a new signing secret, so old tokens stop working.

**Check against an OpenAPI file.** Check against OpenAPI file… compares this backend with a contract you choose, such as an `openapi.json` from your real API. The result lists what is Missing from this backend, a Different method, and Answers that differ. Endpoints that exist only here are fine. Answers made by custom code can't be compared.

**TypeScript types.** Save TypeScript types… writes one file with a type for each collection, content type, request and response, for the app that calls this backend. Save it again after the backend changes.

**Folder.** Shows the backend's folder. In the desktop app, Open folder shows it in your file manager. In a browser, use Export backup to get its files.

From a terminal, the same tools are the `snapshot`, `check` and `types` commands. See the Command line page.
