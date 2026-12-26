import { useEffect, useMemo } from 'react';

import { toArticle } from '@features/help/utils/articles';
import { useCmsEntries } from '@services/cms';
import { ApiError } from '@services/http/errors';
import { useFocusNotifyOnChangeProps } from '@shared/hooks';

/** The largest page that the server gives. */
const PAGE_SIZE = 100;

/**
 * All articles in the language of the app. The search looks through every one of them, so
 * `articles` stays undefined until the last page is there.
 */
export function useArticles() {
  const notifyOnChangeProps = useFocusNotifyOnChangeProps();
  const { data, error, fetchStatus, hasNextPage, fetchNextPage, refetch } = useCmsEntries(
    'help-article',
    { limit: PAGE_SIZE, notifyOnChangeProps },
  );
  const isIdle = fetchStatus === 'idle';

  useEffect(() => {
    if (hasNextPage && isIdle && error === null) {
      void fetchNextPage();
    }
  }, [hasNextPage, isIdle, error, fetchNextPage]);

  const articles = useMemo(
    () => (hasNextPage ? undefined : data?.pages.flatMap((page) => page.items.map(toArticle))),
    [data, hasNextPage],
  );

  const onRetry = () => {
    void (hasNextPage ? fetchNextPage() : refetch());
  };

  // Without a connection a request waits instead of failing, which would look like slow loading.
  const isWaiting = fetchStatus === 'paused';
  return {
    articles,
    error: isWaiting ? new ApiError({ code: 'NETWORK', message: 'Offline' }) : error,
    onRetry,
  };
}
