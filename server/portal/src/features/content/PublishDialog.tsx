import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../shared/api/request.ts';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { TextField } from '../../shared/ui/Field.tsx';
import { ErrorNotice } from '../../shared/ui/Message.tsx';
import type { Entry, useChangeEntry } from './content.ts';
import { fromLocalInput, timeZone, toLocalInput } from './times.ts';

type Props = {
  entry: Entry;
  change: ReturnType<typeof useChangeEntry>;
  onClose: () => void;
};

/** The times that are set already are filled in: without them the entry would start now or never end. */
export function PublishDialog({ entry, change, onClose }: Props) {
  const { t } = useTranslation();
  const { state } = entry;
  const [start, setStart] = useState(state === 'scheduled' ? toLocalInput(entry.publishAt) : '');
  const [end, setEnd] = useState(state === 'ended' ? '' : toLocalInput(entry.expireAt));
  const error = change.variables?.action === 'publish' ? change.error : null;
  const refused = error instanceof ApiError ? error.fields : [];
  const zone = t('content.zone', { zone: timeZone().replaceAll('_', ' ') });
  return (
    <ConfirmDialog
      title={t('content.publishTitle')}
      confirm={t(start ? 'content.publishLater' : 'content.publishNow')}
      look="primary"
      isBusy={change.isPending}
      onConfirm={() => {
        change.mutate(
          {
            action: 'publish',
            version: entry.version,
            publishAt: fromLocalInput(start),
            expireAt: fromLocalInput(end),
          },
          { onSuccess: onClose },
        );
      }}
      onCancel={onClose}
    >
      <p>{t(state === 'live' ? 'content.publishLiveText' : 'content.publishText')}</p>
      {state === 'live' ? null : (
        <TextField
          label={t('content.start')}
          hint={t('content.startHint')}
          type="datetime-local"
          value={start}
          onChange={({ target }) => {
            setStart(target.value);
          }}
        />
      )}
      <TextField
        label={t('content.end')}
        hint={t('content.endHint')}
        error={refused.includes('expireAt') ? t('content.endError') : undefined}
        type="datetime-local"
        value={end}
        onChange={({ target }) => {
          setEnd(target.value);
        }}
      />
      <p>{zone}</p>
      {refused.includes('expireAt') ? null : <ErrorNotice error={error} />}
    </ConfirmDialog>
  );
}
