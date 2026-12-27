import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import { Box } from '@shared/components/Box';
import { Text } from '@shared/components/Text';
import { useShake } from '@shared/hooks/useShake';

import { styles } from './styles';
import type { OtpInputProps } from './types';
import { DEFAULT_LENGTH, useOtpInput } from './useOtpInput';

/**
 * Fixed-length one-time-code input. The boxes are only drawn: one real field lies over them, so
 * fast typing, paste and the code from a text message all arrive as one text.
 */
export function OtpInput({
  value,
  onChangeText,
  onComplete,
  length = DEFAULT_LENGTH,
  autoFocus: isAutoFocus = false,
  disabled: isDisabled = false,
  errorText,
  testID,
}: OtpInputProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { boxes, onChange, onFocus, onBlur } = useOtpInput({
    value,
    onChangeText,
    onComplete,
    length,
  });
  const isInvalid = errorText !== undefined && errorText !== '';
  const shakeStyle = useShake(isInvalid);
  const suffix = (part: string) => (testID ? `${testID}.${part}` : undefined);

  return (
    <Box style={styles.root}>
      <Animated.View style={[styles.row, shakeStyle]}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={styles.boxes}
        >
          {boxes.map((box) => (
            <OtpBox
              key={box.key}
              digit={box.digit}
              isCurrent={box.isCurrent}
              isDisabled={isDisabled}
              isInvalid={isInvalid}
              testID={suffix(box.key)}
            />
          ))}
        </View>
        <TextInput
          testID={testID}
          style={styles.input}
          value={value}
          accessibilityLabel={t('otp.label', { total: length })}
          accessibilityState={{ disabled: isDisabled }}
          editable={!isDisabled}
          autoFocus={isAutoFocus}
          keyboardType="number-pad"
          keyboardAppearance={theme.name}
          inputMode="numeric"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          caretHidden
          maxFontSizeMultiplier={1}
          onChangeText={onChange}
          onFocus={onFocus}
          onBlur={onBlur}
        />
      </Animated.View>
      {isInvalid && (
        <Text
          testID={suffix('error')}
          variant="caption"
          color="error"
          align="center"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          {errorText}
        </Text>
      )}
    </Box>
  );
}

type OtpBoxProps = Readonly<{
  digit: string;
  isCurrent: boolean;
  isDisabled: boolean;
  isInvalid: boolean;
  testID?: string;
}>;

function OtpBox({ digit, isCurrent, isDisabled, isInvalid, testID }: OtpBoxProps) {
  styles.useVariants({ focused: isCurrent, invalid: isInvalid, disabled: isDisabled });

  return (
    <View testID={testID} style={styles.box}>
      <Text variant="h3" color={isDisabled ? 'textDisabled' : 'textPrimary'}>
        {digit}
      </Text>
    </View>
  );
}
