import { useState } from 'react';

import type { OtpInputProps } from './types';

export const DEFAULT_LENGTH = 6;

type UseOtpInputParams = Pick<OtpInputProps, 'value' | 'onChangeText' | 'onComplete'> &
  Readonly<{ length: number }>;

/** Logic of the code input: keeps the digits, says when the code is complete, and what each box shows. */
export function useOtpInput({ value, onChangeText, onComplete, length }: UseOtpInputParams) {
  const [isFocused, setIsFocused] = useState(false);
  const currentIndex = Math.min(value.length, length - 1);

  const boxes = Array.from({ length }, (_, index) => ({
    key: `box-${String(index)}`,
    digit: value[index] ?? '',
    isCurrent: isFocused && index === currentIndex,
  }));

  const onChange = (text: string) => {
    const next = text.replaceAll(/\D/g, '').slice(0, length);
    // Typing on after the last digit changes nothing, and must not send a complete code again.
    if (next === value) {
      return;
    }
    onChangeText(next);
    if (next.length === length) {
      onComplete?.(next);
    }
  };

  const onFocus = () => {
    setIsFocused(true);
  };

  const onBlur = () => {
    setIsFocused(false);
  };

  return { boxes, onChange, onFocus, onBlur };
}
