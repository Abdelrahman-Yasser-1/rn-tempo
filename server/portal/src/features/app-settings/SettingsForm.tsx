import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../shared/api/request.ts';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { TextField } from '../../shared/ui/Field.tsx';
import { ErrorNotice, Notice } from '../../shared/ui/Message.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { Switch } from '../../shared/ui/Switch.tsx';
import { UnsavedChanges } from '../../shared/ui/UnsavedChanges.tsx';
import { ReleaseLine } from './ReleaseLine.tsx';
import styles from './settings.module.css';
import {
  hasChanged,
  PLATFORMS,
  useSaveSettings,
  whoIsShutOut,
  type Platform,
  type Settings,
} from './settings.ts';

type Pairs = 'minSupportedVersion' | 'latestVersion' | 'storeUrls';

export function SettingsForm({ saved }: { saved: Settings }) {
  const { t } = useTranslation();
  // What this page started from, to know what was changed here and not by somebody else.
  const [before, setBefore] = useState(saved);
  const [after, setAfter] = useState(saved);
  const [isAsking, setIsAsking] = useState(false);
  const save = useSaveSettings();

  // Somebody else saved, and nothing is being written here: show the newest state.
  if (hasChanged(before, saved) && !hasChanged(before, after)) {
    setBefore(saved);
    setAfter(saved);
  }

  const { closes, platforms } = whoIsShutOut(before, after);
  const wrong = save.error instanceof ApiError ? save.error.fields : [];

  function edit(change: Partial<Settings>) {
    save.reset();
    setAfter((settings) => ({ ...settings, ...change }));
  }

  function send() {
    save.mutate(
      { before, after },
      {
        onSuccess: (result) => {
          setBefore(result);
          setAfter(result);
        },
        onSettled: () => {
          setIsAsking(false);
        },
      },
    );
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (closes || platforms.length > 0) {
      setIsAsking(true);
    } else {
      send();
    }
  }

  const field = (group: Pairs, platform: Platform) => ({
    dir: 'ltr' as const,
    value: after[group][platform],
    onChange: ({ target }: { target: HTMLInputElement }) => {
      edit({ [group]: { ...after[group], [platform]: target.value.trim() } });
    },
  });
  const versionError = (group: Pairs, platform: Platform) =>
    wrong.includes(`${group}.${platform}`) && t('settings.versionError');

  return (
    <form className={styles['form']} onSubmit={submit} noValidate>
      <Section title={t('settings.versions')}>
        <div className={styles['lines']}>
          {PLATFORMS.map((platform) => (
            <ReleaseLine
              key={platform}
              name={t(`common.${platform}`)}
              minimum={after.minSupportedVersion[platform]}
              isClosed={after.maintenance.enabled}
            />
          ))}
        </div>
        {(['minSupportedVersion', 'latestVersion'] as const).map((group) => (
          <fieldset key={group} className={styles['pair']}>
            <legend>{t(group === 'latestVersion' ? 'settings.latest' : 'settings.minimum')}</legend>
            {group === 'latestVersion' ? (
              <p className={styles['help']}>{t('settings.latestHint')}</p>
            ) : null}
            {PLATFORMS.map((platform) => (
              <TextField
                key={platform}
                label={t(`common.${platform}`)}
                error={versionError(group, platform)}
                {...field(group, platform)}
              />
            ))}
          </fieldset>
        ))}
      </Section>
      <Section title={t('settings.maintenance')}>
        <Switch
          label={t('settings.closed')}
          isOn={after.maintenance.enabled}
          onChange={(enabled) => {
            edit({ maintenance: { ...after.maintenance, enabled } });
          }}
        />
        <TextField
          label={t('settings.message')}
          hint={t('settings.messageHint')}
          error={wrong.includes('maintenance.message') && t('settings.messageError')}
          value={after.maintenance.message ?? ''}
          onChange={({ target }) => {
            const { enabled } = after.maintenance;
            // An empty message would replace the text of the app with nothing.
            edit({ maintenance: target.value ? { enabled, message: target.value } : { enabled } });
          }}
        />
      </Section>
      <Section title={t('settings.stores')}>
        <p className={styles['help']}>{t('settings.storesHint')}</p>
        <div className={styles['pair']}>
          {PLATFORMS.map((platform) => (
            <TextField
              key={platform}
              label={t(`common.${platform}`)}
              type="url"
              error={wrong.includes(`storeUrls.${platform}`) && t('settings.storeError')}
              {...field('storeUrls', platform)}
            />
          ))}
        </div>
      </Section>
      <ErrorNotice error={save.error} />
      {hasChanged(before, after) ? (
        <UnsavedChanges
          isSaving={save.isPending}
          onDiscard={() => {
            save.reset();
            setAfter(before);
          }}
        />
      ) : null}
      {save.isSuccess ? <Notice tone="success">{t('settings.saved')}</Notice> : null}
      {isAsking ? (
        <ConfirmDialog
          title={t('settings.confirmTitle')}
          confirm={t('settings.confirm')}
          isBusy={save.isPending}
          onConfirm={send}
          onCancel={() => {
            setIsAsking(false);
          }}
        >
          {closes ? <p>{t('settings.confirmMaintenance')}</p> : null}
          {platforms.map((platform) => (
            <p key={platform}>
              {t('settings.confirmMinimum', {
                platform: t(`common.${platform}`),
                version: after.minSupportedVersion[platform],
              })}
            </p>
          ))}
        </ConfirmDialog>
      ) : null}
    </form>
  );
}
