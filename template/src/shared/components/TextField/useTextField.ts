import { useState } from 'react';
import { KeyboardController } from 'react-native-keyboard-controller';

import type { TextFieldProps } from './types';

type UseTextFieldParams = Pick<
  TextFieldProps,
  'onFocus' | 'onBlur' | 'returnKeyType' | 'onSubmitEditing' | 'submitBehavior'
>;

const focusNextField = () => {
  KeyboardController.setFocusTo('next');
};

/**
 * Logic of the text field: focus state, forwarded focus/blur handlers and password reveal. A Next
 * key without a handler of the screen goes to the next field.
 */
export function useTextField({
  onFocus,
  onBlur,
  returnKeyType,
  onSubmitEditing,
  submitBehavior,
}: UseTextFieldParams) {
  const [isFocused, setIsFocused] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);

  const handleFocus: NonNullable<TextFieldProps['onFocus']> = (event) => {
    setIsFocused(true);
    onFocus?.(event);
  };

  const handleBlur: NonNullable<TextFieldProps['onBlur']> = (event) => {
    setIsFocused(false);
    onBlur?.(event);
  };

  const onToggleReveal = () => {
    setIsRevealed((isShown) => !isShown);
  };

  const isNextKey = returnKeyType === 'next' && onSubmitEditing === undefined;

  return {
    isFocused,
    isRevealed,
    onFocus: handleFocus,
    onBlur: handleBlur,
    onToggleReveal,
    onSubmitEditing: isNextKey ? focusNextField : onSubmitEditing,
    // `submit` keeps the focus here until the next field takes it, so the keyboard stays open.
    submitBehavior: submitBehavior ?? (isNextKey ? ('submit' as const) : undefined),
  };
}
