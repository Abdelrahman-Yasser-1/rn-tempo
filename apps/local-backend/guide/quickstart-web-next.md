---
title: Quick start for Next.js
summary: Point a Next.js app at your backend from the browser and from the server.
screen: [connect]
keywords: [next, nextjs, web, react, env, cors, server, snippet, quick start]
level: basics
questions: [How do I call my backend from Next.js?]
---
# Connect a Next.js app

Start the backend and choose Connect in the toolbar. On the Your app tab, find Snippet and set Framework to Web (Next.js). Runs on stays on This Mac.

Copy the `.env.local` line into your project. It sets `NEXT_PUBLIC_API_URL` to the `localhost` address. The Usage block shows a `fetch` to an example route of your backend. Restart `next dev` after you edit `.env.local`.

Where the code runs matters:

- **In the browser** (client components), the page runs on `http://localhost:3000`, so the backend must allow that origin. Under the snippet, a line says whether CORS allows it. If not, choose Allow http://localhost:3000.
- **On the server** (server components, route handlers), the request comes from Node, so CORS does not apply. With HTTPS, Node does not trust the local CA by itself. Pick Node in Framework to see a Run with the local CA line that sets `NODE_EXTRA_CA_CERTS`, and start `next dev` the same way.

The `NEXT_PUBLIC_` prefix puts the value in the browser bundle. That is fine for a local address, but keep secrets out of it.

To check it worked, load the page and open Traffic. Each request your app sends shows at the top, from the browser or the server.
