import { Icon } from '@shared/components';

const FILLED = { home: 'home-filled', user: 'user-filled', settings: 'settings-filled' } as const;

type TabIconProps = Readonly<{ name: keyof typeof FILLED; isFocused: boolean; size: number }>;

/** Icon of a tab: a line, or full for the chosen one. */
export function TabIcon({ name, isFocused, size }: TabIconProps) {
  return isFocused ? (
    <Icon name={FILLED[name]} size={size} color="onPrimary" />
  ) : (
    <Icon name={name} size={size} color="textSecondary" />
  );
}
