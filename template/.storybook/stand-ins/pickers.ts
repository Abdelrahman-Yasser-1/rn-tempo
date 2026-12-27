/** Choosing a file here always ends with Cancel. */
const cancelled = () => Promise.resolve({ didCancel: true });

export const launchCamera = cancelled;
export const launchImageLibrary = cancelled;
export const pick = () => Promise.resolve([]);
export const keepLocalCopy = () => Promise.resolve([]);
export const types = {};
export const errorCodes = {};
export const isErrorWithCode = () => false;
