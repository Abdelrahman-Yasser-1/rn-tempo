---
title: Live requests
summary: Open a WebSocket or an event stream from the engine and watch its messages.
screen: [requests]
keywords: [websocket, ws, sse, event stream, server-sent events, live, realtime, message, subprotocol]
level: testing
---
# Watch a WebSocket or an event stream

Pick WS or SSE under Live in the method list. Send becomes Connect, and the engine opens the connection and holds it, so CORS does not apply. Press Disconnect, or close the tab, to end it.

The messages fill the right side, newest last. Each row shows its time, its direction and the first line of the message. Choose a row to see the whole message and copy it. Type in Filter messages to find one, and Clear empties the list. The engine keeps the newest 1,000 messages of each connection. Headers shows the handshake headers.

For a WebSocket, write a message in the box under the list and press Send message, or Command (Control off a Mac) and Enter. Pick JSON to check the message before it goes. A `Sec-WebSocket-Protocol` header offers its subprotocols, and the one the server picked shows beside the status. Received and Sent show one direction.

An event stream receives only. It opens as a GET, or as a POST when the request has a body, and each event shows its name.

Code writes a live request in JavaScript, Swift, Kotlin or Dart, with each one's realtime client. A live request has no cURL form, so Code opens the languages directly.

Live requests need this computer's engine, not a team server. Save keeps a live request as a file like any other, and a collection run skips it because it stays open.
