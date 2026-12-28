---
'@rn-tempo/create-app': patch
---

`tempo env add` copies the scripts of an existing env, so they no longer miss `yarn assets`, `--main-activity`, icon pruning or `ios:<env>:release`. `tempo env remove` deletes all of them.
