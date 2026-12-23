# Docs regions

A docs region is a pair of comments, `#region <name>` and `#endregion <name>`, in a template source file. The docs site shows the code between them (`AnnotatedCode` with `region`). The docs build fails when a region is missing, so do not rename or delete one without changing its page.

Rules:

- A region adds comment lines only.
- A region never starts or ends inside a `@tempo-feature` block, so it survives when a module is removed.
- Use a region only when a file is too long to show whole. Short files are shown whole or with `highlight`.
- Files whose lines are generated (`ios/Config/*.xcconfig`) get no regions: the next run would remove them.
- `package.json` and `knip.json` cannot hold comments.

Paths are relative to `template/`. Pages are in `docs/content/docs/walkthrough/`.

| Region | File | Page |
| --- | --- | --- |
| `env-files` | `android/app/build.gradle` | `android.mdx` |
| `flavors` | `android/app/build.gradle` | `android.mdx` |
| `prod-signing-guard` | `android/app/build.gradle` | `android.mdx` |
| `deep-links` | `android/app/src/main/AndroidManifest.xml` | `android.mdx` |
| `env-meta` | `scripts/native/ios-envs.rb` | `ios.mdx` |
| `startup-gate` | `src/app/App.tsx` | `app-start.mdx` |
| `handle-unauthorized` | `src/services/http/client.ts` | `http-and-tokens.mdx` |
| `groups` | `src/navigation/RootNavigator.tsx` | `navigation.mdx` |
| `intercept-link` | `src/navigation/linking.ts` | `navigation.mdx` |
| `render-with-providers` | `src/test-utils/renderWithProviders.tsx` | `tests.mdx` |
| `android-lanes` | `fastlane/Fastfile` | `release.mdx` |
