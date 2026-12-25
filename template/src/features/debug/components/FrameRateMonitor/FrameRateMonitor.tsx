import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { useFrameRate } from '@features/debug/hooks/useFrameRate';
import { useFrameRateStore } from '@features/debug/store/frameRate.store';
import type { FrameReading } from '@features/debug/utils/frameMeter';
import { Text } from '@shared/components';
import { HIT_SLOP } from '@shared/constants/touch';

import { styles } from './styles';

function useNumbers() {
  const { t } = useTranslation('app');

  return (thread: 'UI' | 'JS', reading: FrameReading | null): string =>
    reading === null
      ? t('debug.frameRate.waiting', { thread })
      : t('debug.frameRate.numbers', {
          thread,
          now: Math.round(reading.now),
          average: Math.round(reading.average),
          worst: Math.round(reading.worst),
        });
}

function FrameRateNumbers() {
  const { t } = useTranslation('app');
  const { ui, js, startOver } = useFrameRate();
  const numbers = useNumbers();
  const lines = [numbers('UI', ui), numbers('JS', js)];

  return (
    <Pressable
      accessibilityHint={t('debug.frameRate.startAgain')}
      accessibilityLabel={lines.join('. ')}
      accessibilityRole="button"
      hitSlop={HIT_SLOP}
      onPress={startOver}
      style={styles.numbers}
      testID="frame-rate"
    >
      {lines.map((line) => (
        <Text color="textInverse" key={line.slice(0, 2)} style={styles.line} variant="caption">
          {line}
        </Text>
      ))}
    </Pressable>
  );
}

/** The frame rate of both threads, over every screen, once the debug menu has switched it on. */
export function FrameRateMonitor() {
  const isShown = useFrameRateStore((state) => state.isShown);

  return isShown ? <FrameRateNumbers /> : null;
}
