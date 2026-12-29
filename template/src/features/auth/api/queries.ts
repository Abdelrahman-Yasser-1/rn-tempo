import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuthStore } from '@features/auth/store/auth.store';

import { fetchMe } from './auth.api';
import { authKeys } from './keys';

/** The current user from `/auth/me`; fresh results are mirrored into the auth store. */
export function useMeQuery() {
  const client = useQueryClient();
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const query = useQuery({ queryKey: authKeys.me(), queryFn: fetchMe });
  const { data } = query;

  useEffect(() => {
    if (
      data &&
      sessionVersion === useAuthStore.getState().sessionVersion &&
      client.getQueryData(authKeys.me()) === data
    ) {
      useAuthStore.getState().setUser(data);
    }
  }, [client, data, sessionVersion]);

  return query;
}
