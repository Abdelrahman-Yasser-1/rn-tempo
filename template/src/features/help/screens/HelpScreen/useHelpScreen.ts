import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform } from 'react-native';

import { SEARCH_DEBOUNCE_MS } from '@features/help/constants';
import { useArticles } from '@features/help/hooks/useArticles';
import { groupArticles, searchArticles } from '@features/help/utils/articles';
import type { SettingsStackParamList } from '@navigation/types';
import { useDebounce } from '@shared/hooks';

/** Logic of the help screen: the articles, the search and the answers that are open. */
export function useHelpScreen() {
  const { t } = useTranslation('help');
  const navigation = useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'Help'>>();
  const { articles, error, onRetry } = useArticles();
  const [search, setSearch] = useState('');
  const [openKeys, setOpenKeys] = useState<readonly string[]>([]);
  const query = useDebounce(search.trim(), SEARCH_DEBOUNCE_MS);

  const found = useMemo(() => searchArticles(articles ?? [], query), [articles, query]);
  const groups = useMemo(() => groupArticles(found), [found]);
  const countText =
    articles === undefined || query === '' ? undefined : t('search.count', { count: found.length });

  // Android reads the count by itself, because it is a live region. iOS has no live regions.
  useEffect(() => {
    if (Platform.OS === 'ios' && countText !== undefined) {
      AccessibilityInfo.announceForAccessibility(countText);
    }
  }, [countText]);

  return {
    /** Undefined while they are loading. */
    articles,
    error,
    groups,
    countText,
    search,
    openKeys,
    onSearchChange: setSearch,
    onOpenKeysChange: setOpenKeys,
    onRetry,
    onContact: () => {
      navigation.navigate('Contact');
    },
    onBack: navigation.goBack,
  };
}
