# @rn-tempo/create-app

## 1.0.0-beta.0

### Major Changes

- 101bd95: First release of the template, the CLI and the shared configs.

### Minor Changes

- b847d5f: `--cms strapi`, together with `--with-backend`, creates a project whose team writes content in Strapi. `.tempo.json` records the choice, so `tempo upgrade` keeps Strapi's files up to date.
- af15e59: `@rn-tempo/create-app --features none` creates a project without optional modules. An empty `--features=` does the same; it used to be ignored.
- b4583e7: Add `@rn-tempo/create-app --with-backend`: the project gets an API with a PostgreSQL database in `server/`, and `tempo upgrade` updates it too. `.tempo.json` has a new optional field, `backend`.

### Patch Changes

- bbe6aab: Rename the deep-link scheme inside `e2e/`, so the Maestro flows of a renamed project open their own links.
- b8bf14d: `tempo env add` and `tempo env remove` also update the env lists in `parseEnv.ts`, the debug menu, the Podfile, the Fastfile and `build.yml`. An app built for a custom env no longer stops at startup.
- b8bf14d: `tempo env add` copies the scripts of an existing env, so they no longer miss `yarn assets`, `--main-activity`, icon pruning or `ios:<env>:release`. `tempo env remove` deletes all of them.
- dcce229: `tempo g feature` no longer lists `--feature`, which it always ignored.
- 1c27846: Format a new project after the install, so `yarn verify` passes for a project name of any length.
- 604efa1: `tempo g feature` and `tempo g screen --register` put the import where the lint rule wants it, also next to imports over several lines, and the generated feature passes `yarn verify`.
- 505c052: `tempo g feature` keeps the files of an existing `specs/<feature>/`, also with `--force`, so you can write the spec first.
- 6e2b9ba: `tempo rename` no longer breaks an app whose name and display name are the same word, such as `Demo`. The display name was written into the Xcode project and other places that need the app name.
- c942256: Do not copy a local template's lint cache into a new project.
- b5cd416: Do not copy a local template's test reports (`coverage/`) and built Storybook (`storybook-static/`) into a new project.
- 77432be: Test files of the app no longer fail now and then with `EADDRINUSE`: each test worker has its own ports for the test backend.
- 0812c1d: `tempo upgrade --apply` no longer fails when you deleted a file that the release changed. It applies the rest and lists that file under `skipped`.
- 57fa3c7: `@rn-tempo/create-app --without <modules>` also works with prompts: the named modules start unticked.
- Updated dependencies [b847d5f]
- Updated dependencies [b4583e7]
  - @rn-tempo/contracts@1.0.0-beta.0
