import { useNavigation } from '@react-navigation/native';
import { useDeferredValue, useMemo, useState } from 'react';

import { groupStoryFiles } from '@features/component-preview/utils/groupStoryFiles';
import { openStories } from '@features/component-preview/utils/stories';

/** Logic of the list of components: the search and where a row goes. */
export function useComponentListScreen() {
  const navigation = useNavigation();
  const [search, setSearch] = useState('');
  const query = useDeferredValue(search);
  const paths = useMemo(() => openStories()?.paths ?? [], []);
  const groups = useMemo(() => groupStoryFiles(paths, query), [paths, query]);

  return {
    search,
    onSearchChange: setSearch,
    groups,
    onOpen: (path: string) => {
      navigation.navigate('ComponentPreview', { path });
    },
    onBack: () => {
      navigation.goBack();
    },
  };
}
