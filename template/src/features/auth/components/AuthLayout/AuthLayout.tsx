import { View } from 'react-native';

import { Header, Logo, Screen, Text } from '@shared/components';

import { styles } from './styles';
import type { AuthLayoutProps } from './types';

const LOGO_SIZE = 76;

/**
 * Shell of the sign-in family of screens: the logo or a back button, a large title, the fields, and
 * the buttons at the bottom, where a thumb reaches them. The main one stays above the keyboard.
 */
export function AuthLayout({
  onBack,
  title,
  subtitle,
  children,
  action,
  moreActions,
  testID,
}: AuthLayoutProps) {
  const headerTestID = testID?.replace(/-screen$/, '.header');

  return (
    <Screen
      preset="scroll"
      keyboardAware
      padding="xl"
      contentContainerStyle={[styles.content, onBack === undefined ? styles.first : styles.next]}
      header={onBack === undefined ? undefined : <Header onBack={onBack} testID={headerTestID} />}
      footer={action === undefined ? undefined : { main: action, more: moreActions }}
      testID={testID}
    >
      {onBack === undefined && (
        <Logo tile width={LOGO_SIZE} testID={testID?.replace(/-screen$/, '.logo')} />
      )}
      <View style={[styles.titles, onBack === undefined && styles.belowLogo]}>
        <Text variant="display" accessibilityRole="header">
          {title}
        </Text>
        {subtitle !== undefined && subtitle !== '' && <Text color="textSecondary">{subtitle}</Text>}
      </View>
      {children}
    </Screen>
  );
}
