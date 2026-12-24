# Server

A real API for the app, with a PostgreSQL database. You need Node 24.11 or newer.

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

Then set `API_BASE_URL=http://localhost:4000/api/v1` in the app's `.env.dev` and build the app again.

Before you push: `yarn verify`.
