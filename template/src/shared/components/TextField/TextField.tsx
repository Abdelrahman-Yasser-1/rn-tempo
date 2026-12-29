import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from 'react-native';
import Animated from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import { Box } from '@shared/components/Box';
import { FieldLabel } from '@shared/components/FieldLabel';
import { FieldMessage } from '@shared/components/FieldMessage';
import { IconButton } from '@shared/components/IconButton';
import { Text } from '@shared/components/Text';
import { useRtl } from '@shared/hooks/useRtl';
import { useShake } from '@shared/hooks/useShake';
import { inputAlignment } from '@theme/inputAlignment';
import { getSelectionColors } from '@theme/selectionColors';

import { styles } from './styles';
import type { TextFieldProps } from './types';
import { useTextField } from './useTextField';

const DEFAULT_MULTILINE_LINES = 4;

type PasswordToggleProps = Readonly<{
  isRevealed: boolean;
  isDisabled: boolean;
  onToggle: () => void;
  testID?: string;
}>;

function PasswordToggle({ isRevealed, isDisabled, onToggle, testID }: PasswordToggleProps) {
  const { t } = useTranslation();

  return (
    <IconButton
      testID={testID}
      icon={isRevealed ? 'eye-off' : 'eye'}
      size="sm"
      disabled={isDisabled}
      accessibilityLabel={t(isRevealed ? 'a11y.hidePassword' : 'a11y.showPassword')}
      accessibilityState={{ checked: isRevealed }}
      onPress={onToggle}
    />
  );
}

type AffixProps = Readonly<{ content: ReactNode; testID?: string }>;

/** Nothing for an empty slot; a string is styled as secondary text, any other node as given. */
function Affix({ content, testID }: AffixProps) {
  if (content === undefined || content === null || content === '') {
    return null;
  }
  return typeof content === 'string' ? (
    <Text testID={testID} color="textSecondary">
      {content}
    </Text>
  ) : (
    content
  );
}

type AdornmentProps = Readonly<{ content: ReactNode }>;

/** An edge slot (icon, button); nothing when empty. */
function Adornment({ content }: AdornmentProps) {
  return content === undefined || content === null ? null : (
    <Box style={styles.adornment}>{content}</Box>
  );
}

/**
 * Labelled text input with helper and error text, start/end adornments, in-field prefix and
 * suffix, a read-only style and, for `secureTextEntry`, a show/hide toggle.
 */
export function TextField({
  ref,
  label,
  required: isRequired,
  subLabel,
  tooltip,
  helperText,
  errorText,
  disabled: isDisabled = false,
  readOnly: isReadOnly = false,
  left,
  right,
  prefix,
  suffix,
  secureTextEntry: isSecure = false,
  multiline: isMultiline = false,
  numberOfLines,
  accessibilityLabel,
  accessibilityState,
  returnKeyType,
  submitBehavior,
  onSubmitEditing,
  onFocus,
  onBlur,
  testID,
  ...rest
}: TextFieldProps) {
  const { theme } = useUnistyles();
  const {
    isFocused,
    isRevealed,
    onFocus: handleFocus,
    onBlur: handleBlur,
    onToggleReveal,
    onSubmitEditing: handleSubmitEditing,
    submitBehavior: keyBehavior,
  } = useTextField({ onFocus, onBlur, returnKeyType, onSubmitEditing, submitBehavior });
  const isRtl = useRtl();
  const isInvalid = errorText !== undefined && errorText !== '';
  const shakeStyle = useShake(isInvalid);
  styles.useVariants({
    multiline: isMultiline,
    focused: isFocused && !isReadOnly,
    invalid: isInvalid,
    readOnly: isReadOnly,
    disabled: isDisabled,
  });

  const state = { ...accessibilityState, disabled: isDisabled };
  const message = isInvalid ? errorText : helperText;
  const endAdornment = isSecure ? (
    <PasswordToggle
      testID={testID ? `${testID}.toggle` : undefined}
      isRevealed={isRevealed}
      isDisabled={isDisabled}
      onToggle={onToggleReveal}
    />
  ) : (
    right
  );
  const messageKind = isInvalid ? 'error' : 'helper';

  return (
    <Box style={styles.root}>
      {label !== undefined && (
        <FieldLabel
          testID={testID ? `${testID}.label` : undefined}
          label={label}
          required={isRequired}
          subLabel={subLabel}
          tooltip={tooltip}
        />
      )}
      <Animated.View style={[styles.container, shakeStyle]}>
        <Adornment content={left} />
        <Affix content={prefix} testID={testID ? `${testID}.prefix` : undefined} />
        <TextInput
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityState={state}
          placeholderTextColor={theme.colors.textSecondary}
          {...getSelectionColors(theme)}
          maxFontSizeMultiplier={1.5}
          {...rest}
          ref={ref}
          testID={testID}
          multiline={isMultiline}
          numberOfLines={numberOfLines}
          editable={!isDisabled && !isReadOnly}
          readOnly={isReadOnly || undefined}
          secureTextEntry={isSecure && !isRevealed}
          style={[
            styles.input,
            inputAlignment(isRtl),
            isMultiline && styles.multilineHeight(numberOfLines ?? DEFAULT_MULTILINE_LINES),
          ]}
          returnKeyType={returnKeyType}
          submitBehavior={keyBehavior}
          onSubmitEditing={handleSubmitEditing}
          onFocus={handleFocus}
          onBlur={handleBlur}
        />
        <Affix content={suffix} testID={testID ? `${testID}.suffix` : undefined} />
        <Adornment content={endAdornment} />
      </Animated.View>
      {message !== undefined && message !== '' && (
        <FieldMessage
          key={messageKind}
          testID={testID ? `${testID}.${messageKind}` : undefined}
          variant={messageKind}
          message={message}
        />
      )}
    </Box>
  );
}
