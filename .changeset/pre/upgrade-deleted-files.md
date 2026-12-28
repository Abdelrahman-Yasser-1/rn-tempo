---
'@rn-tempo/create-app': patch
---

`tempo upgrade --apply` no longer fails when you deleted a file that the release changed. It applies the rest and lists that file under `skipped`.
