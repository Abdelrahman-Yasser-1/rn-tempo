import { useTranslation } from 'react-i18next';

import { useFormat } from '../../shared/i18n/format.ts';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { QueryView } from '../../shared/ui/Message.tsx';
import { useAudience, type NewNotification } from './notifications.ts';

type Props = {
  notification: NewNotification;
  /** `undefined` is everybody. */
  name: string | undefined;
  isBusy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** The last step: it says how many people get it, and lets nobody send to no one. */
export function SendDialog({ notification, name, isBusy, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  const { number } = useFormat();
  const audience = useAudience(notification);
  const people = audience.data?.people ?? 0;
  return (
    <ConfirmDialog
      title={
        name === undefined
          ? t('notifications.sendToAllTitle')
          : t('notifications.sendToOneTitle', { name })
      }
      confirm={people > 0 ? t('notifications.sendNow') : undefined}
      look="primary"
      isBusy={isBusy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <QueryView query={audience}>
        {() =>
          people > 0 ? (
            <>
              <p>
                <strong>{t('notifications.people', { people: number(people) })}</strong>
              </p>
              <p>{t('notifications.sendText')}</p>
            </>
          ) : (
            <p>{t(name === undefined ? 'notifications.nobodyAtAll' : 'notifications.nobody')}</p>
          )
        }
      </QueryView>
    </ConfirmDialog>
  );
}
