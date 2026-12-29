import type { IconName } from '@assets/generated/icons.types';

/** What a card of the drawing shows. */
export type FanFace =
  | Readonly<{ kind: 'word'; word: string }>
  | Readonly<{ kind: 'icon'; icon: IconName }>
  | Readonly<{ kind: 'logo' }>;

/** Four small cards, then the large one on top. */
export type Fan = readonly [FanFace, FanFace, FanFace, FanFace, FanFace];

export type Slide = Readonly<{
  id: string;
  fan: Fan;
  titleKey: 'onboarding.slide1.title' | 'onboarding.slide2.title' | 'onboarding.slide3.title';
  bodyKey: 'onboarding.slide1.body' | 'onboarding.slide2.body' | 'onboarding.slide3.body';
}>;

// Keys of the `app` namespace, declared here so the i18n extractor keeps them.
// t('onboarding.slide1.title', { ns: 'app', defaultValue: 'Welcome' })
// t('onboarding.slide1.body', { ns: 'app', defaultValue: 'A production-ready starting point for your next app.' })
// t('onboarding.slide2.title', { ns: 'app', defaultValue: 'Your language, your way' })
// t('onboarding.slide2.body', { ns: 'app', defaultValue: 'Choose from five languages, with full right-to-left support.' })
// t('onboarding.slide3.title', { ns: 'app', defaultValue: 'Ready to go' })
// t('onboarding.slide3.body', { ns: 'app', defaultValue: 'Sign in or create an account to get started.' })
const icon = (name: IconName): FanFace => ({ kind: 'icon', icon: name });
/** Said the same way whatever the language of the app is, so these are not translated. */
const word = (text: string): FanFace => ({ kind: 'word', word: text });

export const SLIDES: readonly Slide[] = [
  {
    id: 'welcome',
    fan: [icon('home'), icon('search'), icon('bell'), icon('settings'), { kind: 'logo' }],
    titleKey: 'onboarding.slide1.title',
    bodyKey: 'onboarding.slide1.body',
  },
  {
    id: 'language',
    fan: [word('Hallo'), word('Bonjour'), word('Hola'), word('Hello'), word('مرحبًا')],
    titleKey: 'onboarding.slide2.title',
    bodyKey: 'onboarding.slide2.body',
  },
  {
    id: 'ready',
    fan: [icon('user'), icon('mail'), icon('lock'), icon('star'), icon('check')],
    titleKey: 'onboarding.slide3.title',
    bodyKey: 'onboarding.slide3.body',
  },
];
