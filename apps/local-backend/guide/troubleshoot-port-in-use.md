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

For a running backend, open Settings, change Port and choose Save settings. Use the restart action to apply the new port. Update your app's API address afterward.

The current Settings screen needs a running backend. If a conflict prevents startup, close the backend process and edit the `port` value in its folder's `backend.json` to an unused port from 1 to 65535, then start it again. The Change port action opens Settings, but cannot edit a failed backend there yet.
