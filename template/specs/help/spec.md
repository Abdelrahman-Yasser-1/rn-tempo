---
status: implemented
owner: rn-tempo
created: 2026-12-26
sources: src/services/cms, src/services/http, backend/handlers
---

# Help center

## Problem

A person with a question has to leave the app and write a mail. Most questions have a short answer that the team has written many times already.

## User stories

- As a user with a question, I want to find the answer in the app, in my language, so that I do not have to wait for somebody.
- As a user who finds no answer, I want to write to the team from the same place.
- As an editor, I want to add and correct answers without a new version of the app.

## Acceptance criteria

- **AC-1** Given published articles, when Help opens, then the questions are shown in groups, and a group without questions is not shown. Pressing a question opens its answer in its place, pressing it again closes it, and other open answers stay open.
- **AC-2** Given the search field, when the user types words, then only the questions stay whose question or answer has all of them, in the language of the app and also without accents. The number of answers is shown and read out.
- **AC-3** Given no question matches, then the screen says so and leads to the contact form.
- **AC-4** Given the articles are loading, missing, or cannot be loaded, also without a connection, then the screen says so. An error has a "Try again" button. Articles that were loaded before stay readable.
- **AC-5** Given an article has no text in the language of the app, then it is shown in English and says so.
- **AC-6** Given the contact form, then it asks for a topic (account, problem, idea, something else) and a message of 1 to 2,000 characters. It says who gets the message and that the answer comes by email. Near the limit it shows how many characters are used.
- **AC-7** Given a complete form, when it is sent, then a message confirms it and the user is back on the screen before. When sending fails, the form says why and keeps the text.
- **AC-8** Given too many messages in an hour, when the user sends another, then the form says in how many minutes to try again, and keeps the text.
- **AC-9** Given a text that was not sent, when the user leaves the form, then the app asks first. "Keep writing" stays, and "Leave" goes back without sending.
- **AC-10** Given Settings, then "Help" opens the questions and "Contact support" opens the contact form.

## Out of scope

- A chat, attachments, and a list of the messages that were sent.
- "Was this helpful?" buttons.
- Help for people who are not signed in. The server only takes messages from a known person.

## Open questions

-
