import type { Field } from 'api/contract/admin/content-types.ts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { Button } from '../../shared/ui/Button.tsx';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { ErrorNotice } from '../../shared/ui/Message.tsx';
import { useRemoveEntry, type Entry, type useChangeEntry } from './content.ts';
import styles from './content.module.css';
import { PublishDialog } from './PublishDialog.tsx';
import { missingFields } from './values.ts';

type Props = {
  entry: Entry;
  fields: readonly Field[];
  change: ReturnType<typeof useChangeEntry>;
  isEditing: boolean;
};

export function EntryActions({ entry, fields, change, isEditing }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useRemoveEntry(entry.id);
  const [asking, setAsking] = useState<'publish' | 'unpublish' | 'remove'>();
  const close = () => {
    setAsking(undefined);
  };
  const { state, hasChanges } = entry;
  const missing = missingFields(fields, entry.values);
  const isTimesOnly = (state === 'live' || state === 'scheduled') && !hasChanges;
  const why = missing.length
    ? t('content.missing', { fields: missing.map(({ label }) => label).join(', ') })
    : t('content.saveFirst');
  const failed = change.variables?.action === 'unpublish' ? change.error : null;
  return (
    <div className={styles['actions']}>
      <div className={styles['buttons']}>
        <Button
          look={isTimesOnly ? 'plain' : 'primary'}
          disabled={isEditing || missing.length > 0 || change.isPending}
          onClick={() => {
            change.reset();
            setAsking('publish');
          }}
        >
          {t(isTimesOnly ? 'content.changeTimes' : 'content.publish')}
        </Button>
        {state === 'draft' ? (
          <Button
            disabled={isEditing}
            onClick={() => {
              setAsking('remove');
            }}
          >
            {t('content.remove')}
          </Button>
        ) : (
          <Button
            disabled={isEditing || change.isPending}
            onClick={() => {
              setAsking('unpublish');
            }}
          >
            {t('content.unpublish')}
          </Button>
        )}
      </div>
      {isEditing || missing.length > 0 ? <p className={styles['note']}>{why}</p> : null}
      <ErrorNotice error={failed ?? remove.error} />
      {asking === 'publish' ? (
        <PublishDialog entry={entry} change={change} onClose={close} />
      ) : null}
      {asking === 'unpublish' ? (
        <ConfirmDialog
          title={t('content.unpublishTitle')}
          confirm={t('content.unpublish')}
          isBusy={change.isPending}
          onConfirm={() => {
            change.mutate({ action: 'unpublish' }, { onSettled: close });
          }}
          onCancel={close}
        >
          <p>{t('content.unpublishText')}</p>
        </ConfirmDialog>
      ) : null}
      {asking === 'remove' ? (
        <ConfirmDialog
          title={t('content.removeTitle', { name: entry.title })}
          confirm={t('content.remove')}
          isBusy={remove.isPending}
          onConfirm={() => {
            remove.mutate(undefined, {
              onSuccess: () => void navigate('/content', { replace: true }),
              onError: close,
            });
          }}
          onCancel={close}
        >
          <p>{t('content.removeText')}</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
