# @rn-tempo/tsconfig

The TypeScript settings of RN-TEMPO, a React Native template.

```sh
yarn add --dev --exact @rn-tempo/tsconfig@beta @react-native/typescript-config typescript
```

| File | What it is |
| --- | --- |
| `base.json` | Strict checks only: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch` |
| `react-native.json` | The settings of React Native plus those checks |

```json
{ "extends": "@rn-tempo/tsconfig/react-native.json" }
```

## More

[Docs](https://rn-tempo-docs.vercel.app/docs/standards) · [Source and issues](https://github.com/Abdelrahman-Yasser-1/rn-tempo). It is a beta: things can still change before 1.0.0.
