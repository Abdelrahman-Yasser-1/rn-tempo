const ignoreCall = () => {
  // The preview has no panel that lists the calls.
};

/** What `storybook/actions` is in the app (see `metro.config.js`): a story only needs something to call. */
export const action = () => ignoreCall;
