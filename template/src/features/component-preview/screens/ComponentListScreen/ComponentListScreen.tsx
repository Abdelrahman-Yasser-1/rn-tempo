import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { EmptyState, Header, ListGroup, ListItem, Screen, TextField } from '@shared/components';

import { styles } from './styles';
import { useComponentListScreen } from './useComponentListScreen';

/** Development builds only. Every component that has a story file, by feature. */
export function ComponentListScreen() {
  const { t } = useTranslation('app');
  const vm = useComponentListScreen();

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={
        <Header
          title={t('debug.components.title')}
          onBack={vm.onBack}
          testID="component-list.header"
        />
      }
      testID="component-list-screen"
    >
      <View style={styles.search}>
        <TextField
          label={t('debug.components.search')}
          value={vm.search}
          onChangeText={vm.onSearchChange}
          autoCapitalize="none"
          autoCorrect={false}
          testID="component-list.search"
        />
      </View>
      {vm.groups.length === 0 && (
        <EmptyState
          title={t('debug.components.empty.title')}
          message={t('debug.components.empty.message')}
        />
      )}
      {vm.groups.map(({ group, files }) => (
        <ListGroup key={group} title={group === 'shared' ? t('debug.components.shared') : group}>
          {files.map(({ name, path }) => (
            <ListItem
              key={path}
              title={name}
              showChevron
              accessibilityRole="button"
              onPress={() => {
                vm.onOpen(path);
              }}
              testID={`component-list.item-${name}`}
            />
          ))}
        </ListGroup>
      ))}
    </Screen>
  );
}
