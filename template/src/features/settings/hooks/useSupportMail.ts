import { useTranslation } from 'react-i18next';

import { APP_VERSION } from '@config/constants';
import { ENV } from '@config/env';
import { openEmail } from '@services/linking/linking';
import type { ListItemProps } from '@shared/components';

/** The row "Contact support" as a link that writes a mail to the team. */
export function useSupportMail() {
  const { t } = useTranslation('settings');
  return {
    subtitle: ENV.SUPPORT_EMAIL,
    accessibilityRole: 'link',
    onPress: () => {
      void openEmail({
        to: ENV.SUPPORT_EMAIL,
        subject: t('support.subject', { version: APP_VERSION }),
      });
    },
  } as const satisfies Partial<ListItemProps>;
}
