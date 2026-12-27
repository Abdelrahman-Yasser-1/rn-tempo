import { Platform, View } from 'react-native';

import { useListGroup } from '@shared/components/ListGroup';
import { ListItemContent } from '@shared/components/ListItemContent';
import { PressSurface } from '@shared/components/PressSurface';
import { HIT_SLOP } from '@shared/constants/touch';

import { styles } from './styles';
import type { ListItemProps } from './types';

const CHEVRON = { type: 'chevron' } as const;

/** Row with a title, optional subtitle and leading/trailing content; pressable with `onPress`. */
export function ListItem({
  title,
  subtitle,
  meta,
  layout,
  leading,
  trailing,
  left,
  right,
  showChevron: shouldShowChevron = false,
  showDivider: shouldShowDivider = false,
  disabled: isDisabled = false,
  accessibilityLabel,
  accessibilityState,
  onPress,
  testID,
  ...rest
}: ListItemProps) {
  const state = { ...accessibilityState, disabled: isDisabled };
  const isGrouped = useListGroup();
  styles.useVariants({ divider: shouldShowDivider && !isGrouped, grouped: isGrouped });

  const content = (
    <>
      {isGrouped && Platform.OS === 'ios' && (
        <View style={styles.line(leading?.type === 'icon' && leading.tone !== undefined)} />
      )}
      <ListItemContent
        title={title}
        subtitle={subtitle}
        meta={meta}
        layout={layout}
        leading={leading}
        trailing={trailing ?? (shouldShowChevron && onPress !== undefined ? CHEVRON : undefined)}
        left={left}
        right={right}
        partsTestID={testID}
      />
    </>
  );

  if (onPress === undefined) {
    return (
      <View testID={testID} style={styles.root}>
        {content}
      </View>
    );
  }

  return (
    <PressSurface
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)}
      accessibilityState={state}
      hitSlop={HIT_SLOP}
      {...rest}
      testID={testID}
      disabled={isDisabled}
      onPress={onPress}
      style={styles.root}
    >
      {content}
    </PressSurface>
  );
}
