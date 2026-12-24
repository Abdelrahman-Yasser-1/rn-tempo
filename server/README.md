# Server

A real API for the app, with a PostgreSQL database and a portal for the team. You need Node 24.11 or newer.

```sh
yarn install
yarn setup       # once: writes api/.env
yarn db:local    # a database without Docker. Leave it running
```

In a second terminal:

```sh
yarn seed        # once: demo user, products and announcements
yarn dev         # http://localhost:4000/docs
```

Then start the app. Sign in with `emilys` / `emilyspass`, or make an account: the code that is mailed to you is a file in `api/.mail`.

The app finds the server because its `.env.dev` has `API_BASE_URL=http://localhost:4000/api/v1`. That file is read during the build, so build the app again after a change.

For the portal, in a third terminal:

```sh
yarn create-owner   # once: your account
yarn portal         # http://localhost:5173
```

Is there a `compose.override.yaml` here? Then the team writes content in Strapi. After `yarn setup`, start everything with `docker compose --profile dev up --build`, and open `https://localhost:8444/admin`. Mails are on `http://localhost:8025`. For the demo user, run `docker compose --profile dev run --rm migrate node scripts/seed.ts` once.

Before you push: `yarn verify`.
