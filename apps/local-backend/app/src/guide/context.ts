import { createContext } from 'react';
/** The shell owns the sheet so help links can open it from any screen. */
export const GuideContext = createContext<(page: string) => void>(() => undefined);
