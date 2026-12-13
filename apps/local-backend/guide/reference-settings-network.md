---
title: Network settings
summary: Slow every answer down with a delay or a network preset and turn test mode on or off.
screen: [settings]
keywords: [network, delay, latency, slow, 3g, 4g, timeout, throttle, test mode]
level: advanced
questions: [How do I make the backend slow?]
---
# Network

The Network section in Settings makes the whole backend as slow as a real connection.

- **Delay**: No delay, A fixed time (Wait in ms) or A random time in a range (Shortest and Longest in ms). A delay is at most 60000 ms.
- **Network**: Instant, Fast Wi-Fi, 4G, Slow 3G, Timeout or Custom. The text under the list says what each one does. Download and Upload (kbps) are optional and override the preset's speeds. Custom uses only the speeds you type.
- **Timeout** holds the request, then closes the connection without an answer. Timeout after (ms) sets when, up to 120000, and is 30000 when left empty. Custom with a timeout holds requests the same way.
- **Test mode** turns every delay, speed limit and timeout off, and fixes the clock and random values, so automated tests are fast and repeatable.

Choose Save network settings. It applies to the next request.

An endpoint can set its own delay and network under Speed in its form. A scenario's own delay wins over both.

One request can turn test mode on with the header `x-tempo-test-mode: 1`. Add `x-tempo-test-delays: 1` to keep the delays anyway. The `serve` command's `--test-mode` flag starts the backend in test mode.
