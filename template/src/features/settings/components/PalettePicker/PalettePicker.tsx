import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { ScopedTheme } from 'react-native-unistyles';

import { Logo, Text } from '@shared/components';
import { useRtl } from '@shared/hooks';
import { themeKey, type ThemePalette } from '@theme/index';

import { styles } from './styles';

const LOGO = 116;

type PalettePickerProps = Readonly<{
  /** Name of the group for a screen reader. */
  label: string;
  options: readonly Readonly<{ palette: ThemePalette; name: string }>[];
  value: ThemePalette;
  /** The cards show their colors in this mode. */
  mode: 'light' | 'dark';
  onChange: (palette: ThemePalette) => void;
  testID: string;
}>;

/** A dark card with the logo drawn in the colors of the theme around it. */
function Preview() {
  const isRtl = useRtl();

  return (
    <View style={styles.preview(isRtl)}>
      <View style={styles.logo(isRtl)}>
        <Logo width={LOGO} color="accent" />
      </View>
    </View>
  );
}

function Option({
  name,
  isSelected,
  children,
  onPress,
  testID,
}: Readonly<{
  name: string;
  isSelected: boolean;
  children: ReactNode;
  onPress: () => void;
  testID: string;
}>) {
  styles.useVariants({ selected: isSelected });

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ checked: isSelected, selected: isSelected }}
      onPress={onPress}
      style={styles.option}
      testID={testID}
    >
      <View style={styles.ring}>{children}</View>
      <View style={styles.name}>
        <View style={styles.circle}>{isSelected && <View style={styles.dot} />}</View>
        <Text variant={isSelected ? 'bodyStrong' : 'bodyMedium'} style={styles.label}>
          {name}
        </Text>
      </View>
    </Pressable>
  );
}

/** The color palettes as cards, two in a row. Each shows its own colors. */
export function PalettePicker({
  label,
  options,
  value,
  mode,
  onChange,
  testID,
}: PalettePickerProps) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={styles.root}
      testID={`${testID}-group`}
    >
      {options.map(({ palette, name }) => (
        <Option
          key={palette}
          name={name}
          isSelected={palette === value}
          onPress={() => {
            onChange(palette);
          }}
          testID={`${testID}-${palette}`}
        >
          <ScopedTheme name={themeKey(palette, mode)}>
            <Preview />
          </ScopedTheme>
        </Option>
      ))}
      {/* A last card without a neighbour keeps the size of the others. */}
      {options.length % 2 === 1 && <View style={styles.option} />}
    </View>
  );
}
