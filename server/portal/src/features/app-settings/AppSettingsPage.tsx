import { useTranslation } from 'react-i18next';

import { useAppConfig } from '../../shared/app-config/app-config.ts';
import { QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { SettingsForm } from './SettingsForm.tsx';

export function AppSettingsPage() {
  const { t } = useTranslation();
  const config = useAppConfig();
  return (
    <Page title={t('settings.title')} lead={t('settings.lead')}>
      <QueryView query={config}>{(saved) => <SettingsForm saved={saved} />}</QueryView>
    </Page>
  );
}
