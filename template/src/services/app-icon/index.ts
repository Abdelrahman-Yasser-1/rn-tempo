import NativeAppIcon from './NativeAppIcon';

const nativeNames = {
  default: null,
  sapphire: 'Sapphire',
  amber: 'Amber',
  orchid: 'Orchid',
} as const;

export type AppIconName = keyof typeof nativeNames;

export const appIconService = {
  /** Whether the system can switch launcher icons in this build. */
  isSupported: (): boolean => NativeAppIcon?.isSupported() ?? false,

  /** Read the persisted system selection, including after a cold start. */
  async getIcon(): Promise<AppIconName> {
    if (!NativeAppIcon?.isSupported()) {
      return 'default';
    }
    const name = await NativeAppIcon.getIcon();
    const known = (['sapphire', 'amber', 'orchid'] as const).find(
      (icon) => nativeNames[icon] === name,
    );
    // The primary icon has no name. Another name is an icon that an older version of the app had.
    return known ?? 'default';
  },

  /** Apply a bundled alternate or restore the primary icon. */
  async setIcon(name: AppIconName): Promise<void> {
    if (!NativeAppIcon?.isSupported()) {
      throw new Error('Alternate app icons are unsupported');
    }
    try {
      await NativeAppIcon.setIcon(nativeNames[name]);
    } catch (error) {
      // iOS 26 can change the icon and still fail, because its own alert could not be shown.
      if ((await NativeAppIcon.getIcon()) !== nativeNames[name]) {
        throw error;
      }
    }
  },
};
