// Route contract (C12). Route names and params are fixed; navigators are built in WS3 task 3.9.

export type AuthStackParamList = {
  Onboarding: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  Otp: { target: string; purpose: 'register' | 'reset-password' };
  ResetPassword: { email: string; code: string };
};

// The three lists below hold the page of a tab and the screens that open from it. Only the page is
// inside the tabs; the others are above them, in the root stack (ADR-044).
export type HomeStackParamList = {
  Home: undefined;
  // @tempo-feature:samples:start
  ItemsList: undefined;
  ItemDetails: { itemId: number };
  ItemEdit: { itemId: number };
  ItemCreate: undefined;
  // @tempo-feature:samples:end
  // @tempo-feature:cms:start
  WhatsNew: undefined;
  // @tempo-feature:cms:end
  // @tempo-feature:notification-center:start
  Notifications: undefined;
  // @tempo-feature:notification-center:end
};

export type ProfileStackParamList = {
  Profile: undefined;
  EditProfile: undefined;
};

export type SettingsStackParamList = {
  Settings: undefined;
  Language: undefined;
  Theme: undefined;
  TextSize: undefined;
  About: undefined;
  ChangePassword: undefined;
  DeleteAccount: undefined;
  // @tempo-feature:app-lock:start
  AppLock: undefined;
  // @tempo-feature:app-lock:end
  // @tempo-feature:help-center:start
  Help: undefined;
  Contact: undefined;
  // @tempo-feature:help-center:end
  // @tempo-feature:app-icons:start
  AppIcon: undefined;
  // @tempo-feature:app-icons:end
  // @tempo-feature:notification-center:start
  NotificationSettings: undefined;
  // @tempo-feature:notification-center:end
};

export type MainTabsParamList = {
  HomeTab: undefined;
  ProfileTab: undefined;
  SettingsTab: undefined;
};

type ScreensAboveTabs = Omit<HomeStackParamList, 'Home'> &
  Omit<ProfileStackParamList, 'Profile'> &
  Omit<SettingsStackParamList, 'Settings'>;

export type RootStackParamList = ScreensAboveTabs & {
  Auth: undefined;
  Main: undefined;
  ForceUpdate: undefined;
  Maintenance: undefined;
  NotFound: undefined;
  WebView: { url: string; title?: string }; // @tempo-feature:webview
  DynamicFormFlow: { flowId: string }; // @tempo-feature:dynamic-forms
  // Non-prod only.
  DebugMenu: undefined;
  NetworkLog: undefined;
  // @tempo-feature:storybook:start
  ComponentList: undefined;
  /** `path` is the key of a story file. */
  ComponentPreview: { path: string };
  // @tempo-feature:storybook:end
};
