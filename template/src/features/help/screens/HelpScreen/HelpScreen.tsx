import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { GroupId } from '@features/help/constants';
import type { Article } from '@features/help/utils/articles';
import {
  Accordion,
  Button,
  EmptyState,
  ErrorState,
  Header,
  Icon,
  ListShimmer,
  Markdown,
  Screen,
  SectionHeader,
  Text,
  TextField,
} from '@shared/components';

import { styles } from './styles';
import { useHelpScreen } from './useHelpScreen';

// t('groups.account', { ns: 'help', defaultValue: 'Your account' })
// t('groups.privacy', { ns: 'help', defaultValue: 'Privacy and security' })
// t('groups.app', { ns: 'help', defaultValue: 'Using the app' })
// t('groups.other', { ns: 'help', defaultValue: 'Other questions' })
const GROUP_TITLES = {
  account: 'groups.account',
  privacy: 'groups.privacy',
  app: 'groups.app',
  other: 'groups.other',
} as const satisfies Record<GroupId, ParseKeys<'help'>>;

export function HelpScreen() {
  const { t } = useTranslation('help');
  const vm = useHelpScreen();

  // A closed answer is not drawn, so typing in the search field stays fast with many articles.
  const toItem = ({ key, question, answer, isInEnglish }: Article) => ({
    key,
    title: question,
    content: vm.openKeys.includes(key) ? (
      <View style={styles.answer}>
        {isInEnglish && (
          <Text variant="caption" color="textSecondary">
            {t('inEnglish')}
          </Text>
        )}
        <Markdown>{answer}</Markdown>
      </View>
    ) : null,
  });

  const renderQuestions = () => (
    <>
      <TextField
        value={vm.search}
        onChangeText={vm.onSearchChange}
        placeholder={t('search.label')}
        accessibilityLabel={t('search.label')}
        left={<Icon name="search" color="textSecondary" />}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        testID="help.search-input"
      />
      <View accessibilityLiveRegion="polite">
        {vm.countText !== undefined && (
          <Text color="textSecondary" testID="help.count">
            {vm.countText}
          </Text>
        )}
      </View>
      {vm.groups.map(({ id, articles }) => (
        <View key={id} style={styles.group}>
          <SectionHeader title={t(GROUP_TITLES[id])} />
          <Accordion
            items={articles.map(toItem)}
            allowMultiple
            expandedKeys={vm.openKeys}
            onChange={vm.onOpenKeysChange}
            testID="help.articles"
          />
        </View>
      ))}
      {vm.groups.length === 0 ? (
        <EmptyState
          animation="search"
          title={t('notFound.title')}
          message={t('notFound.message')}
          actionLabel={t('contact.title')}
          onAction={vm.onContact}
          testID="help.not-found"
        />
      ) : (
        <View style={styles.contact}>
          <Text color="textSecondary">{t('contact.more')}</Text>
          <Button
            title={t('contact.title')}
            variant="outline"
            onPress={vm.onContact}
            testID="help.contact-button"
          />
        </View>
      )}
    </>
  );

  const renderContent = () => {
    if (vm.articles === undefined) {
      return vm.error === null ? (
        <ListShimmer testID="help.loading" />
      ) : (
        <ErrorState animated error={vm.error} onRetry={vm.onRetry} testID="help.error" />
      );
    }
    return vm.articles.length === 0 ? (
      <EmptyState
        animation="empty"
        title={t('noArticles.title')}
        message={t('noArticles.message')}
        actionLabel={t('contact.title')}
        onAction={vm.onContact}
        testID="help.empty"
      />
    ) : (
      renderQuestions()
    );
  };

  return (
    <Screen
      preset="scroll"
      keyboardAware
      contentContainerStyle={styles.content}
      header={<Header title={t('title')} onBack={vm.onBack} testID="help.header" />}
      testID="help-screen"
    >
      <View style={styles.body}>{renderContent()}</View>
    </Screen>
  );
}
