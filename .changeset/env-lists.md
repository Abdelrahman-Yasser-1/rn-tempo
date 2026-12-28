---
'@rn-tempo/create-app': patch
---

`tempo env add` and `tempo env remove` also update the env lists in `parseEnv.ts`, the debug menu, the Podfile, the Fastfile and `build.yml`. An app built for a custom env no longer stops at startup.
