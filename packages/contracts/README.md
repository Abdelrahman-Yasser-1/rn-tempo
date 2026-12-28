# @rn-tempo/contracts

The file formats of RN-TEMPO, a React Native template. The CLI and the template read them, so you rarely install this package yourself.

- JSON schemas in `schemas/`, for `.tempo.json`, the manifest of a module and the log of an AI session.
- Functions for the `@tempo-feature` markers, which say what code belongs to a module: `scanMarkers`, `validateMarkers`, `stripFeature`.

An editor checks `.tempo.json` when the file names its schema:

```json
{ "$schema": "https://unpkg.com/@rn-tempo/contracts/schemas/tempo.schema.json" }
```

## More

[Docs](https://rn-tempo-docs.vercel.app/docs/cli/feature) · [Source and issues](https://github.com/Abdelrahman-Yasser-1/rn-tempo). It is a beta: things can still change before 1.0.0.
