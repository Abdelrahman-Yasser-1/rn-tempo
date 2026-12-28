---
'@rn-tempo/create-app': patch
---

`tempo rename` no longer breaks an app whose name and display name are the same word, such as `Demo`. The display name was written into the Xcode project and other places that need the app name.
