# @rn-tempo/commitlint-config

The [commitlint](https://commitlint.js.org) rules of RN-TEMPO, a React Native template: Conventional Commits, always with a scope from a list.

```sh
yarn add --dev --exact @rn-tempo/commitlint-config@beta @commitlint/cli
```

```js
// commitlint.config.mjs
import { createConfig } from '@rn-tempo/commitlint-config';

export default createConfig({ extraScopes: ['checkout'] });
```

For the list without your own scopes: `export { default } from '@rn-tempo/commitlint-config';`

## More

[Docs](https://rn-tempo-docs.vercel.app/docs/standards) · [Source and issues](https://github.com/Abdelrahman-Yasser-1/rn-tempo). It is a beta: things can still change before 1.0.0.
