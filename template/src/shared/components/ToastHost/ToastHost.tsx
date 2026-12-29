import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import type {
  ToastAnimationConfig,
  ToastConfig,
  ToastConfigParams,
} from 'react-native-toast-message';
import { useUnistyles } from 'react-native-unistyles';

import type { IconName } from '@assets/generated/icons.types';
import type { ToastExtras, ToastType } from '@services/toast/toast';
import { Button } from '@shared/components/Button';
import { GlassSurface } from '@shared/components/GlassSurface';
import { Icon } from '@shared/components/Icon';
import { IconButton } from '@shared/components/IconButton';
import { Text } from '@shared/components/Text';
import { MOTION_MS } from '@shared/constants/motion';

import { styles } from './styles';
import type { ToastHostProps } from './types';
import { useIsInPlace, useToastOffset } from './useToastHost';

const ICON: Record<ToastType, IconName> = {
  success: 'circle-check',
  error: 'circle-x',
  info: 'info',
  warning: 'alert-triangle',
};

const MAX_ACTIONS = 2;

const ANIMATION: ToastAnimationConfig = { type: 'timing', duration: MOTION_MS.base };

type ToastCardProps = Readonly<
  { type: ToastType } & Pick<
    ToastConfigParams<ToastExtras | undefined>,
    'text1' | 'text2' | 'isVisible' | 'onPress' | 'props' | 'hide'
  >
>;

function ToastCard({ type, text1, text2, isVisible, onPress, props, hide }: ToastCardProps) {
  // The host renders outside the app's Suspense boundaries, so it must not suspend on i18n.
  const { t } = useTranslation(undefined, { useSuspense: false });
  const isInPlace = useIsInPlace(isVisible);
  const actions = (props?.actions ?? []).slice(0, MAX_ACTIONS);

  return (
    <View testID={`toast.${type}.edge`} style={styles.edge}>
      <GlassSurface
        tint="surface"
        isInPlace={isInPlace}
        style={styles.card}
        solidStyle={styles.solid}
      >
        <View style={styles.header}>
          <Pressable
            accessible
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            accessibilityLabel={text2 ? `${text1 ?? ''}. ${text2}` : text1}
            testID={`toast.${type}`}
            style={styles.content}
            onPress={onPress}
          >
            <Icon name={ICON[type]} color={type} />
            <View style={styles.body}>
              {text1 !== undefined && (
                <Text testID={`toast.${type}.title`} variant="bodyStrong">
                  {text1}
                </Text>
              )}
              {text2 !== undefined && (
                <Text
                  testID={`toast.${type}.description`}
                  variant="bodySmall"
                  color="textSecondary"
                >
                  {text2}
                </Text>
              )}
            </View>
          </Pressable>
          {props?.isClosable === true && (
            <IconButton
              testID={`toast.${type}.close`}
              icon="close"
              size="sm"
              accessibilityLabel={t('toast.close')}
              onPress={() => {
                hide();
              }}
            />
          )}
        </View>
        {actions.length > 0 && (
          <View style={styles.actions}>
            {actions.map((action) => (
              <Button
                key={action.label}
                testID={`toast.${type}.action.${action.label}`}
                title={action.label}
                variant="ghost"
                size="sm"
                onPress={() => {
                  action.onPress();
                  hide();
                }}
              />
            ))}
          </View>
        )}
      </GlassSurface>
    </View>
  );
}

function renderer(type: ToastType) {
  return ({
    text1,
    text2,
    isVisible,
    onPress,
    props,
    hide,
  }: ToastConfigParams<ToastExtras | undefined>) => (
    <ToastCard
      type={type}
      text1={text1}
      text2={text2}
      isVisible={isVisible}
      onPress={onPress}
      props={props}
      hide={hide}
    />
  );
}

const config: ToastConfig = {
  success: renderer('success'),
  error: renderer('error'),
  info: renderer('info'),
  warning: renderer('warning'),
};

/** Mount once near the root (inside providers) to render `toast.show(...)` calls with theme tokens. */
export function ToastHost({ position = 'bottom', keyboardHeight = 0 }: ToastHostProps) {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const bottomOffset = useToastOffset({
    inset: insets.bottom,
    keyboardHeight,
    gap: theme.spacing.sm,
  });

  return (
    <Toast
      config={config}
      animationConfig={ANIMATION}
      position={position}
      topOffset={insets.top + theme.spacing.sm}
      bottomOffset={bottomOffset}
      // The library knows the keyboard of an iPhone only, so the offset has it already.
      avoidKeyboard={false}
    />
  );
}
