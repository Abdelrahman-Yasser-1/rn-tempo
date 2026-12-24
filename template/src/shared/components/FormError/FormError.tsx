import { Text } from '@shared/components/Text';

import type { FormErrorProps } from './types';

/** What went wrong with a whole form, above its button. Announced politely to screen readers. */
export function FormError({ message, testID }: FormErrorProps) {
  if (message === undefined) {
    return null;
  }
  return (
    <Text
      testID={testID}
      variant="bodySmall"
      color="error"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      {message}
    </Text>
  );
}
