import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { toast } from '@services/toast/toast';

import { sendMessage } from './support.api';

/** Sends the form. The toast is here and not in the screen, so it also comes after leaving it. */
export function useSendMessageMutation() {
  const { t } = useTranslation('help');
  return useMutation({
    mutationFn: sendMessage,
    // Without a connection it fails at once. By default it would wait, and go out later unnoticed.
    networkMode: 'always',
    onSuccess: () => {
      toast.show({ type: 'success', title: t('contact.sent') });
    },
  });
}
