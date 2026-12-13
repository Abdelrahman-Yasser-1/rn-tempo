---
title: Quick start for Vite
summary: Point a Vite web app at your backend and allow its dev server in CORS.
screen: [connect]
keywords: [vite, web, react, env, cors, localhost, snippet, quick start]
level: basics
questions: [How do I call my backend from a Vite app?, How do I fix a CORS error in Vite?]
---
# Connect a Vite app

Start the backend and choose Connect in the toolbar. On the Your app tab, find Snippet. Set Framework to Web (Vite). Runs on is set to This Mac, which is right for a browser on this computer.

The snippet has two blocks. Copy the `.env.local` line into your project; it sets `VITE_API_URL` to the `localhost` address. The Usage block shows a `fetch` that adds an example route of your backend to that address.

Two things trip people up:

- Vite only exposes variables that start with `VITE_`, and it reads `.env.local` when the dev server starts. Restart the dev server after you change it.
- Your page runs on `http://localhost:5173`, another origin, so the backend must send CORS headers. Under the snippet, a line says whether CORS allows that origin. If not, choose Allow http://localhost:5173. If your dev server uses another port, add it under Allowed origins in Settings, in Faults, CORS and sessions.

With HTTPS, the panel also shows whether browsers on this Mac trust the local CA. See the Trust HTTPS on a device page if they do not.

To check it worked, load the page and open Traffic. Your request appears at the top with its status.
