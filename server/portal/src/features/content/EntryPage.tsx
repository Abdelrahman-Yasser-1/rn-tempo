import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { useEntry } from './content.ts';
import { EntryEditor } from './EntryEditor.tsx';

export function EntryPage() {
  const { t } = useTranslation();
  const entry = useEntry(Number(useParams()['id']));
  return (
    <Page
      title={entry.data?.entry.title ?? t('content.title')}
      lead={<Link to="/content">{t('content.back')}</Link>}
    >
      <QueryView query={entry}>{(found) => <EntryEditor {...found} />}</QueryView>
    </Page>
  );
}
