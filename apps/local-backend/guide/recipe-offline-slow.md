---
title: Test offline and slow networks
summary: Make the backend slow, flaky or unreachable to see how your app copes.
screen: [settings]
keywords: [offline, slow, network, latency, faults, failure, timeout, 3g, recipe]
level: testing
questions: [How do I test my app offline?, How do I simulate a slow network?]
---
# Test offline and slow networks

1. Open the backend's Settings. The backend must be running.
2. To make it slow, go to Network. Pick a Network preset such as Slow 3G, or set a Delay. Choose Save network settings. The Network settings page explains each choice.
3. To make it unreachable, go to Faults, CORS and sessions and tick Offline (refuse every connection). Choose Save faults and CORS. Each connection now closes at once, as if there were no network. Untick it and save again to come back online.
4. To make it flaky, fill in Failure rate (%) with a Failure status such as 503, or Dropped connections (%), and save. Random choices repeat for the same request number, so a run behaves the same way twice.
5. Use your app and watch its loading, retry and error states. The line under the form counts the requests that failed, were dropped or were refused.
6. For one endpoint only, open Mocks, choose Edit on its row and use Speed and Faults. An empty box means the backend's value.

Offline here only refuses connections to this backend. Your device's own network keeps working.

In test mode, faults are off unless a request sends `x-tempo-test-faults: 1`. To slow one endpoint for a moment, pick its built-in `slow` scenario, which waits 3 seconds.
