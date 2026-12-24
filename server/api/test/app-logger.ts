/** Stands in for the app's logger, which needs React Native. */
const silent = () => undefined;
export const logger = { debug: silent, info: silent, warn: silent, error: silent };
