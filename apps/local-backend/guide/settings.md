---
title: Settings
summary: Change server options, manage certificates and use backend tools.
screen: [settings]
keywords: [port, https, certificate, response, backend]
level: advanced
---
# Backend settings

Settings belongs to the selected backend. Start that backend before opening it: the current screen needs the running backend to read and save its settings. Team members need administrative access to this place.

The server section controls the port, HTTPS, token lifetimes and media size limit. Save settings writes those values. Port and HTTPS changes take effect after a restart; the screen offers a restart action when one is needed. If HTTPS is selected without a certificate, the backend serves HTTP until a certificate is created.

Other sections configure delays and network behavior, shared response settings, fault simulation, webhooks, push and OAuth. Each section has its own controls and save actions. Read the question-mark help beside unfamiliar options before changing them.

Certificates shows whether a certificate is ready and offers creation and device trust actions. Local trust controls are available in the desktop app. Backend tools include exporting a backup, restoring into a new folder, checking an OpenAPI file and saving TypeScript types for your app's requests and responses. Restoring leaves the current backend unchanged. Read confirmations before changing a trust store.
