# @rn-tempo/contracts

## 1.0.0-beta.0

### Minor Changes

- b847d5f: `--cms strapi`, together with `--with-backend`, creates a project whose team writes content in Strapi. `.tempo.json` records the choice, so `tempo upgrade` keeps Strapi's files up to date.
- b4583e7: Add `@rn-tempo/create-app --with-backend`: the project gets an API with a PostgreSQL database in `server/`, and `tempo upgrade` updates it too. `.tempo.json` has a new optional field, `backend`.
