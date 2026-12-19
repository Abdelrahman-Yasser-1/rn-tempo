---
title: Chain requests with variables
summary: Copy a value from one response, like a login token, into the requests after it.
screen: [requests]
keywords: [variables, environment, chain, token, extract, tests, saved requests, recipe]
level: testing
questions: [How do I use a value from one response in the next request?, How do I chain requests?]
---
# Chain requests with variables

1. Open Requests. Choose Environment at the top right (⌘E), then Manage environments, select Local and choose Duplicate. Local is built in and can't keep copied values, but the copy can. Name it, for example `Dev`, then choose Back to requests and pick `Dev` from the Environment menu to make it active.
2. Send the first request, such as a login.
3. Under Tests, choose Add variable. Name it `token`, keep JSON value and type the path, such as `accessToken` or `data.items[0].id`. In the response, choose a value under Tree to copy its path.
4. Choose Run checks again or send it again. Under Tests in the response, the copied value shows with Put in Dev. Choose it to keep the value in the environment.
5. In the next request, write `{{token}}` wherever it belongs: the URL, a header, the body or the Bearer Token under Authorization. The chip under the URL shows the value, or turns red when it is missing.
6. Choose Save on each request and put them in the same folder. Start the names with numbers, like `1 Login` and `2 Orders`, because a run goes in name order.

When you run the folder, each value a request copies fills in the requests after it, with no Put in step. Mark a variable as a secret in Manage environments to keep its value out of the saved file.
