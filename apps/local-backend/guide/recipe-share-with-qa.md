---
title: Share my backend with QA
summary: Let a tester use your backend over Wi-Fi or hand them a copy they can run themselves.
screen: [connect]
keywords: [share, qa, tester, wifi, lan, backup, team, link, recipe]
level: basics
questions: [How do I let a tester use my backend?, How do I give QA a copy of my backend?]
---
# Share my backend with QA

The Share screen in the rail can't make a share link yet. These ways work today.

**On the same Wi-Fi**

1. Start the backend and open Connect in the toolbar.
2. Copy the Phone on Wi-Fi address and send it to the tester, or let them scan the QR code under Device QR.
3. They set that address as the API address in the app build they test. Their requests show in Traffic, so you can see what they hit.
4. Keep the backend running while they test. If their device can't reach it, see the Phone can't reach the computer on Wi-Fi page.

**A copy they run themselves**

1. Open the backend's Settings and choose Export backup… under Backup. The file holds the definitions, the data and the media.
2. Send them the file. In the app, they choose Restore into new folder… and start the copy.
3. Secrets and certificates are not in the file. Old sign-in tokens stop working in the copy, so testers sign in again.

The backend folder is plain files, so you can also commit it to git and let the tester open it with Open folder… in the File menu.

**On a team server**, people with an account there can call the backend at its Public API address, which Connect shows.

The Share a backend page explains how share links work.
