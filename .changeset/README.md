# Changesets

Every PR that changes a published package (`packages/*`) or the template adds a changeset:

```sh
yarn changeset
```

Pick the packages and the semver bump, and write a one-line summary. For a change in `template/`, pick `@rn-tempo/create-app`: each CLI version installs the template of the same version.

All packages share one version. How a release is made: `docs/content/docs/upgrades/versions.mdx`.
