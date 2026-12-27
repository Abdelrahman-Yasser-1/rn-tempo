import { initI18nInstance } from '@services/i18n/i18n';
import { alignLayoutDirection, getInitialLanguage } from '@services/i18n/languageManager';

/** Bootstrap step 2: pick the language (stored, device, `en`) and start i18next. Needs storage. */
export async function initI18n(): Promise<void> {
  const language = getInitialLanguage();
  await initI18nInstance(language);
  // React Native reads the direction only when it starts. The start screen still covers the app.
  alignLayoutDirection(language);
}
