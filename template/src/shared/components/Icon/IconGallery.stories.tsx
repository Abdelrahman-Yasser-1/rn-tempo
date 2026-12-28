import type { Meta, StoryObj } from '@storybook/react-native';
import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native-unistyles';

import { ICONS } from '@assets/generated/icons.registry';
import type { IconName } from '@assets/generated/icons.types';
import { Box } from '@shared/components/Box';
import { Button } from '@shared/components/Button';
import { Text } from '@shared/components/Text';
import { TextField } from '@shared/components/TextField';

import { Icon } from './Icon';

/** Drawing every icon at once stops the app for seconds, and the page that shows this one scrolls already. */
const PAGE_SIZE = 48;
const ICON_NAMES = (Object.keys(ICONS) as IconName[]).sort(new Intl.Collator('en').compare);

function IconGallery() {
  const [term, setTerm] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);
  const names = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return needle ? ICON_NAMES.filter((name) => name.includes(needle)) : ICON_NAMES;
  }, [term]);

  return (
    <Box p="md" gap="md">
      <TextField
        label="Search icons"
        value={term}
        onChangeText={(next) => {
          setTerm(next);
          setShown(PAGE_SIZE);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        helperText={`${String(names.length)} of ${String(ICON_NAMES.length)} icons. Use the name: <Icon name="home" />`}
      />
      <Box direction="row" wrap>
        {names.slice(0, shown).map((name) => (
          <Box key={name} align="center" gap="xs" py="sm" style={styles.cell}>
            <Icon name={name} />
            <Text variant="caption" color="textSecondary" align="center" numberOfLines={2}>
              {name}
            </Text>
          </Box>
        ))}
      </Box>
      {names.length > shown && (
        <Button
          title="Show more"
          variant="outline"
          onPress={() => {
            setShown(shown + PAGE_SIZE);
          }}
        />
      )}
    </Box>
  );
}

const styles = StyleSheet.create({
  cell: { width: '25%' },
});

const meta = {
  title: 'Icon/Gallery',
  component: IconGallery,
} satisfies Meta<typeof IconGallery>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Every icon in src/assets/icons, filtered by name. Development only (Storybook). */
export const Gallery: Story = {};
