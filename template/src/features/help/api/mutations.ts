import { useTranslation } from 'react-i18next';

import { useSingleMutation } from '@services/http/useSingleMutation';
import { toast } from '@services/toast/toast';

import { sendMessage } from './support.api';

/** Sends the form. The toast is here and not in the screen, so it also comes after leaving it. */
export function useSendMessageMutation() {
  const { t } = useTranslation('help');
  return useSingleMutation({
    mutationFn: sendMessage,
    onSuccess: () => {
      toast.show({ type: 'success', title: t('contact.sent') });
    },
  });
}
