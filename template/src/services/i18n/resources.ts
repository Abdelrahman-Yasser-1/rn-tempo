import arAccount from '@locales/ar/account.json';
import arAppLock from '@locales/ar/app-lock.json'; // @tempo-feature:app-lock
import arApp from '@locales/ar/app.json';
import arAuth from '@locales/ar/auth.json';
import arCommon from '@locales/ar/common.json';
import arErrors from '@locales/ar/errors.json';
import arHelp from '@locales/ar/help.json'; // @tempo-feature:help-center
import arHome from '@locales/ar/home.json';
import arItems from '@locales/ar/items.json'; // @tempo-feature:samples
import arNotifications from '@locales/ar/notifications.json'; // @tempo-feature:notification-center
import arProfile from '@locales/ar/profile.json';
import arSettings from '@locales/ar/settings.json';
import arValidation from '@locales/ar/validation.json';
import arWhatsNew from '@locales/ar/whats-new.json'; // @tempo-feature:cms
import deAccount from '@locales/de/account.json';
import deAppLock from '@locales/de/app-lock.json'; // @tempo-feature:app-lock
import deApp from '@locales/de/app.json';
import deAuth from '@locales/de/auth.json';
import deCommon from '@locales/de/common.json';
import deErrors from '@locales/de/errors.json';
import deHelp from '@locales/de/help.json'; // @tempo-feature:help-center
import deHome from '@locales/de/home.json';
import deItems from '@locales/de/items.json'; // @tempo-feature:samples
import deNotifications from '@locales/de/notifications.json'; // @tempo-feature:notification-center
import deProfile from '@locales/de/profile.json';
import deSettings from '@locales/de/settings.json';
import deValidation from '@locales/de/validation.json';
import deWhatsNew from '@locales/de/whats-new.json'; // @tempo-feature:cms
import enAccount from '@locales/en/account.json';
import enAppLock from '@locales/en/app-lock.json'; // @tempo-feature:app-lock
import enApp from '@locales/en/app.json';
import enAuth from '@locales/en/auth.json';
import enCommon from '@locales/en/common.json';
import enErrors from '@locales/en/errors.json';
import enHelp from '@locales/en/help.json'; // @tempo-feature:help-center
import enHome from '@locales/en/home.json';
import enItems from '@locales/en/items.json'; // @tempo-feature:samples
import enNotifications from '@locales/en/notifications.json'; // @tempo-feature:notification-center
import enProfile from '@locales/en/profile.json';
import enSettings from '@locales/en/settings.json';
import enValidation from '@locales/en/validation.json';
import enWhatsNew from '@locales/en/whats-new.json'; // @tempo-feature:cms
import esAccount from '@locales/es/account.json';
import esAppLock from '@locales/es/app-lock.json'; // @tempo-feature:app-lock
import esApp from '@locales/es/app.json';
import esAuth from '@locales/es/auth.json';
import esCommon from '@locales/es/common.json';
import esErrors from '@locales/es/errors.json';
import esHelp from '@locales/es/help.json'; // @tempo-feature:help-center
import esHome from '@locales/es/home.json';
import esItems from '@locales/es/items.json'; // @tempo-feature:samples
import esNotifications from '@locales/es/notifications.json'; // @tempo-feature:notification-center
import esProfile from '@locales/es/profile.json';
import esSettings from '@locales/es/settings.json';
import esValidation from '@locales/es/validation.json';
import esWhatsNew from '@locales/es/whats-new.json'; // @tempo-feature:cms
import frAccount from '@locales/fr/account.json';
import frAppLock from '@locales/fr/app-lock.json'; // @tempo-feature:app-lock
import frApp from '@locales/fr/app.json';
import frAuth from '@locales/fr/auth.json';
import frCommon from '@locales/fr/common.json';
import frErrors from '@locales/fr/errors.json';
import frHelp from '@locales/fr/help.json'; // @tempo-feature:help-center
import frHome from '@locales/fr/home.json';
import frItems from '@locales/fr/items.json'; // @tempo-feature:samples
import frNotifications from '@locales/fr/notifications.json'; // @tempo-feature:notification-center
import frProfile from '@locales/fr/profile.json';
import frSettings from '@locales/fr/settings.json';
import frValidation from '@locales/fr/validation.json';
import frWhatsNew from '@locales/fr/whats-new.json'; // @tempo-feature:cms

/** Static resources: every namespace of contract C11, bundled so first render never waits. */
export const resources = {
  en: {
    common: enCommon,
    errors: enErrors,
    help: enHelp, // @tempo-feature:help-center
    validation: enValidation,
    auth: enAuth,
    account: enAccount,
    home: enHome,
    profile: enProfile,
    settings: enSettings,
    items: enItems, // @tempo-feature:samples
    'whats-new': enWhatsNew, // @tempo-feature:cms
    'app-lock': enAppLock, // @tempo-feature:app-lock
    notifications: enNotifications, // @tempo-feature:notification-center
    app: enApp,
  },
  ar: {
    common: arCommon,
    errors: arErrors,
    help: arHelp, // @tempo-feature:help-center
    validation: arValidation,
    auth: arAuth,
    account: arAccount,
    home: arHome,
    profile: arProfile,
    settings: arSettings,
    items: arItems, // @tempo-feature:samples
    'whats-new': arWhatsNew, // @tempo-feature:cms
    'app-lock': arAppLock, // @tempo-feature:app-lock
    notifications: arNotifications, // @tempo-feature:notification-center
    app: arApp,
  },
  es: {
    common: esCommon,
    errors: esErrors,
    help: esHelp, // @tempo-feature:help-center
    validation: esValidation,
    auth: esAuth,
    account: esAccount,
    home: esHome,
    profile: esProfile,
    settings: esSettings,
    items: esItems, // @tempo-feature:samples
    'whats-new': esWhatsNew, // @tempo-feature:cms
    'app-lock': esAppLock, // @tempo-feature:app-lock
    notifications: esNotifications, // @tempo-feature:notification-center
    app: esApp,
  },
  de: {
    common: deCommon,
    errors: deErrors,
    help: deHelp, // @tempo-feature:help-center
    validation: deValidation,
    auth: deAuth,
    account: deAccount,
    home: deHome,
    profile: deProfile,
    settings: deSettings,
    items: deItems, // @tempo-feature:samples
    'whats-new': deWhatsNew, // @tempo-feature:cms
    'app-lock': deAppLock, // @tempo-feature:app-lock
    notifications: deNotifications, // @tempo-feature:notification-center
    app: deApp,
  },
  fr: {
    common: frCommon,
    errors: frErrors,
    help: frHelp, // @tempo-feature:help-center
    validation: frValidation,
    auth: frAuth,
    account: frAccount,
    home: frHome,
    profile: frProfile,
    settings: frSettings,
    items: frItems, // @tempo-feature:samples
    'whats-new': frWhatsNew, // @tempo-feature:cms
    'app-lock': frAppLock, // @tempo-feature:app-lock
    notifications: frNotifications, // @tempo-feature:notification-center
    app: frApp,
  },
};

export const DEFAULT_NAMESPACE = 'common';
