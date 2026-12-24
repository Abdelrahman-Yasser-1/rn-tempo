import type { Field } from 'api/contract/admin/content-types.ts';
import type { Locale } from 'api/contract/content.ts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { ErrorNotice, QueryView } from '../../shared/ui/Message.tsx';
import { Pager, usePage } from '../../shared/ui/Pager.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { Table } from '../../shared/ui/Table.tsx';
import { useVersion, useVersions, type Entry, type useChangeEntry } from './content.ts';
import { Preview } from './Preview.tsx';

type Props = {
  entry: Entry;
  fields: readonly Field[];
  locale: Locale;
  change: ReturnType<typeof useChangeEntry>;
  mayRestore: boolean;
};

function VersionDialog(props: Props & { number: number; onClose: () => void }) {
  const { entry, fields, locale, change, mayRestore, onClose } = props;
  const { t } = useTranslation();
  const { number, languageName } = useFormat();
  const version = useVersion(entry.id, props.number);
  const error = change.variables?.action === 'restore' ? change.error : null;
  const canRestore = mayRestore && props.number !== entry.version;
  return (
    <ConfirmDialog
      title={t('content.versionTitle', {
        number: number(props.number),
        language: languageName(locale),
      })}
      confirm={canRestore ? t('content.restore') : undefined}
      cancel={t('common.close')}
      look="primary"
      isBusy={change.isPending || version.data === undefined}
      onConfirm={() => {
        change.mutate(
          { action: 'restore', version: entry.version, number: props.number },
          { onSuccess: onClose },
        );
      }}
      onCancel={onClose}
    >
      <QueryView query={version}>
        {({ values }) => (
          <Preview type={entry.type} fields={fields} values={values} locale={locale} />
        )}
      </QueryView>
      {canRestore ? <p>{t('content.restoreText')}</p> : null}
      <ErrorNotice error={error} />
    </ConfirmDialog>
  );
}

export function History(props: Props) {
  const { entry, change } = props;
  const { t } = useTranslation();
  const { moment, number } = useFormat();
  const versions = useVersions(entry.id, usePage());
  const [open, setOpen] = useState<number>();
  return (
    <Section title={t('content.history')}>
      <QueryView query={versions}>
        {({ items, total, pageSize }) => (
          <>
            <Table
              label={t('content.versions')}
              columns={[
                t('content.version'),
                t('content.savedAt'),
                t('content.savedBy'),
                t('content.entryTitle'),
                t('admins.actions'),
              ]}
            >
              {items.map((version) => (
                <tr key={version.number}>
                  <td>
                    {number(version.number)}
                    {version.published ? ` (${t('content.inApp')})` : null}
                  </td>
                  <td>{moment(version.savedAt)}</td>
                  <td>
                    <bdi>{version.savedBy}</bdi>
                  </td>
                  <td>
                    <bdi>{version.title}</bdi>
                  </td>
                  <td>
                    <Button
                      aria-label={t('content.lookAt', { number: number(version.number) })}
                      onClick={() => {
                        change.reset();
                        setOpen(version.number);
                      }}
                    >
                      {t('content.look')}
                    </Button>
                  </td>
                </tr>
              ))}
            </Table>
            <Pager total={total} pageSize={pageSize} />
          </>
        )}
      </QueryView>
      {open === undefined ? null : (
        <VersionDialog
          {...props}
          number={open}
          onClose={() => {
            setOpen(undefined);
          }}
        />
      )}
    </Section>
  );
}
