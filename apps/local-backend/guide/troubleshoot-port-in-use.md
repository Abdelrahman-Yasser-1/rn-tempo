---
title: Port already in use
summary: Recover when a backend could not start because its port is occupied.
screen: [home, settings]
keywords: [port, start, error, backend]
level: basics
questions: [How do I fix a port that is in use?]
---
# When a backend could not start

Could not start means the backend process failed to become ready. Read the error shown with the backend: a port conflict is one possible cause, rather than the meaning of every startup error. If another process already uses the configured port, only one of them can listen there.

Stop the other backend or process if you know what it is and no longer need it. Then choose Start again. Home shows the configured port for a backend that is not running, which helps you compare backend rows.

For a running backend, open Settings, change Port in Server and HTTPS and choose Save and restart in the save bar. Update your app's API address afterward.

If a conflict prevents startup, choose Change port. Settings then says another program is using the port and suggests the next one. Choose Start on this port to start the backend there once, then choose Keep port and save it so the next start uses it too.

A new backend never starts on a taken port. When the preset port is used by a listening program or by another backend, create picks the next free one and says so. A start that fails on a busy port reports a free port to try instead, as `suggestedPort` and in `--port` form.
