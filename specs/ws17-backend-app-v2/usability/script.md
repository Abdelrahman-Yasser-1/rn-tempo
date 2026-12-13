# Mockyard usability check: facilitator script (T17.J9)

Before 1.0, five people who have never used Mockyard try five tasks without help. We time each task and note where they get stuck, then fix the top issues. The check passes when **four of the five finish "Connect your app" in under 5 minutes**.

This file is the plan and the script. Results go in a copy of [`results-template.md`](./results-template.md), one per round. T17.J9 stays open until a round meets the bar and its top issues are fixed.

## Who takes part

- Five first-time users: the owner plus four work colleagues who have not opened Mockyard, its docs or its demo videos.
- A mix of what they build helps: at least one web developer and at least one mobile developer (React Native, Swift or Kotlin).
- Each person takes part once. Someone who has seen the app is no longer a first-time user, so a re-test after fixes needs new people.
- Refer to people as P1 to P5 in every note. Keep names, recordings and the consent list out of the repository.

## Before each session

Run the session on the build you plan to release, not a development build.

1. **Check the build.** Each task's screen must exist in this build. If one doesn't yet (for example the share link screen before phase I lands), don't run the check: it is a pre-release check of the whole flow.
2. **Start clean.** Use a fresh macOS user account (or a fresh virtual machine on Windows or Linux) per participant, so the first-run flow, tips, tours and the Get started checklist all start empty. Install Mockyard in that account. Remove any local CA that a previous session trusted, and erase the iOS simulator or Android emulator you will use, so HTTPS trust starts from nothing.
3. **Prepare a test app.** Open one small app that lists products from `<API address>/api/v1/products` and shows a loading, an empty and an error state. It reads its API address from one obvious place (for example `API_URL` in `.env`), which you may point out, because that is knowledge about the app, not about Mockyard. Use the participant's own project instead if it calls an HTTP API and they prefer it. Have it running on the simulator, emulator or browser that suits the participant.
4. **Prepare the AI agent.** Install and sign in to one AI coding tool that supports MCP (Claude Code, Codex or Cursor), the one the participant knows best.
5. **Prepare sharing.** Install `cloudflared`, which share links need. Have a phone with Wi-Fi turned off, to open the link over mobile data.
6. **Prepare recording.** A screen recording with audio, a stopwatch, and a copy of the results sheet. Ask for consent to record before you start.

Plan about 45 minutes: 5 to introduce, up to 35 for the tasks, 5 for the closing questions.

## Introduction (read aloud)

> Thanks for helping. We're testing Mockyard, not you: if something is hard, that's a problem with the app, and it's exactly what we want to find.
>
> I'll give you five tasks, one at a time, on a card. Please think aloud as you go: say what you're looking for, what you expect to happen, and what surprises you.
>
> I can't help or answer questions about how to use the app during a task, because we want to see what happens when you're on your own. You can use anything you would normally use, including the app's own help. If you would give up in real life, just say so, and we'll move on. That's useful too.
>
> Is it OK if I record the screen and audio? The recording stays with me and is deleted after we write up the notes.

## Running a task

- Hand over the task card. Start the stopwatch when they finish reading it.
- Don't help, hint or point. Answer only questions about the test app or the task's goal ("Yes, the products screen is the one"). If they ask how to use Mockyard, say "What would you try?"
- Stop the stopwatch at the task's success signal, or when they say they would give up, or at the time limit (10 minutes). Record the time and whether they finished.
- Note every place they get stuck: where they were (the screen or the step), what they expected, what they tried, and how long it cost. A stuck point is any pause over about 15 seconds, a wrong turn they have to back out of, or a moment they say they're unsure.
- After each task, ask: "On a scale of 1 to 7, how easy or hard was that, where 7 is very easy?" Write down the number and any comment.
- If a task fails, set up its end state yourself before the next task, so the next one starts from where it expects to.

## The five tasks

Read each card as written. The cards describe goals in the user's words and never name a Mockyard button, screen or menu, so the test measures whether the app leads people there.

### Task 1: Connect your app

> You're building this app, and the products API it needs isn't ready yet. Using Mockyard, get the app on this computer to show a list of products.

- **Starts:** Mockyard opened for the first time; the test app running and showing its error or loading state.
- **Success signal:** the test app shows products that come from Mockyard (its first request appears in Mockyard's Traffic).
- **Watch for:** whether they find the sample project or create their own backend, finding the right address for their device (`localhost`, `10.0.2.2` or the network address), HTTPS trust on the simulator or emulator, and CORS for a web app.
- **The bar:** under 5 minutes, without help.

### Task 2: Show an error state

> Your designer wants to see what the products screen looks like when the server fails. Make the app show its error screen, without changing the app's code.

- **Starts:** the end of task 1.
- **Success signal:** the test app shows its error state after a refresh, because the products endpoint now sends a server error.
- **Watch for:** finding the endpoint, understanding scenarios, and whether they know the app has to load again.

### Task 3: Send and save a request

> Check what the API sends back for product 1, from inside Mockyard. Then keep that request, so you can run it again tomorrow without typing it.

- **Starts:** the end of task 2 (put the endpoint back to normal first if they ask; that is part of the task).
- **Success signal:** they sent `GET /api/v1/products/1`, saw the response, and the request is saved in a collection.
- **Watch for:** finding where requests are sent, the address and method fields, reading the response, and saving.

### Task 4: Connect an AI agent

> You want your AI coding tool to see this backend while it writes code. Set up [the tool on this computer] so it can read this backend, then ask it which endpoints the backend has.

- **Starts:** the end of task 3, with the AI tool installed and signed in.
- **Success signal:** the AI tool lists the backend's endpoints, read over MCP from Mockyard.
- **Watch for:** finding where agents are set up, copying the setup into the tool, restarting the tool, and understanding what the agent is allowed to change.

### Task 5: Share a link

> A tester who works from home needs to try the app against this backend from their own phone, on mobile data. Give them a link that works. Use this phone to check it.

- **Starts:** the end of task 4, with `cloudflared` installed and the phone on mobile data.
- **Success signal:** the link, opened on the phone with Wi-Fi off, returns the product list.
- **Watch for:** finding sharing, understanding that the link is public, and any expiry or key settings.

## Closing questions

1. What was the hardest part, and why?
2. Was there a moment you expected the app to do something it didn't?
3. Would you use this at work? What would stop you?
4. Is there anything else you'd like to tell us?

## After all five sessions

1. **Fill in the results sheet** within a day, from the notes and the recordings.
2. **Check the bar:** how many of the five finished task 1 in under 5 minutes. Four or more passes.
3. **List the issues.** Merge stuck points that have the same cause into one issue. For each, count how many participants hit it and give it a severity:
   - **1, blocker:** they could not finish the task because of it.
   - **2, major:** it cost more than about 2 minutes, or sent them down a wrong path.
   - **3, minor:** a hesitation or a moment of doubt that they got past alone.
4. **Pick the top issues:** rank by severity, then by how many people hit it. Fix every blocker, and every major issue that two or more people hit. Each fix is a normal task with a link back to this round's results.
5. **Delete the recordings** once the notes are written up, as promised in the introduction.
6. **Close or repeat.** If the bar was met and the top issues are fixed, tick T17.J9 with a link to the results. If the bar was missed, fix the top issues and run task 1 again with new first-time users.
