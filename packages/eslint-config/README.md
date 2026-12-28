# @rn-tempo/eslint-config

The [ESLint](https://eslint.org) rules of RN-TEMPO, a React Native template: TypeScript, React Native, tests, code quality, and which folder may import what.

```sh
yarn add --dev --exact @rn-tempo/eslint-config@beta eslint typescript
```

```js
// eslint.config.mjs
import { createConfig } from '@rn-tempo/eslint-config';

export default createConfig({ root: import.meta.dirname });
```

| Option | What it does |
| --- | --- |
| `root` | The project folder. Required |
| `structure` | Turns on the rules for folders and imports. They expect the folders of the template. Default: off |
| `stories` | With `structure`, every shared component needs a story. Default: off |
| `dependencies` | Which code may import a package, added to the list of the template |

## More

[Docs](https://rn-tempo-docs.vercel.app/docs/standards) · [Source and issues](https://github.com/Abdelrahman-Yasser-1/rn-tempo). It is a beta: things can still change before 1.0.0.
