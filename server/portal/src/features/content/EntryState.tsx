import { useTranslation } from 'react-i18next';

import { useFormat } from '../../shared/i18n/format.ts';
import { Facts } from '../../shared/ui/Facts.tsx';
import type { Entry } from './content.ts';
import styles from './content.module.css';
import { typeLabel } from './values.ts';

/** One sentence about what people see now. */
function useStateText(): (entry: Entry) => string {
  const { t } = useTranslation();
  const { moment } = useFormat();
  return ({ state, publishAt, expireAt }) => {
    switch (state) {
      case 'draft':
        return t('content.stateText.draft');
      case 'scheduled':
        return t('content.stateText.scheduled', { at: moment(publishAt ?? '') });
      case 'ended':
        return t('content.stateText.ended', { at: moment(expireAt ?? '') });
      case 'live':
        return expireAt
          ? t('content.stateText.liveUntil', { at: moment(expireAt) })
          : t('content.stateText.live');
    }
  };
}

export function EntryState({ entry }: { entry: Entry }) {
  const { t } = useTranslation();
  const { moment, number } = useFormat();
  const stateText = useStateText();
  return (
    <>
      <p className={styles['state']} data-state={entry.state}>
        {stateText(entry)} {entry.hasChanges ? t('content.newerSaved') : null}
      </p>
      <Facts
        items={[
          [t('content.type'), <bdi key="type">{typeLabel(entry.type)}</bdi>],
          [t('content.slug'), <bdi key="slug">{entry.slug}</bdi>],
          [
            t('content.version'),
            t('content.versionSaved', {
              number: number(entry.version),
              at: moment(entry.savedAt),
            }),
          ],
        ]}
      />
    </>
  );
}
