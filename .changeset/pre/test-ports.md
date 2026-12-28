---
'@rn-tempo/create-app': patch
---

Test files of the app no longer fail now and then with `EADDRINUSE`: each test worker has its own ports for the test backend.
