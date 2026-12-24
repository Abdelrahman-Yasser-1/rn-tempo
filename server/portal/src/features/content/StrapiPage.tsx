import { useTranslation } from 'react-i18next';

import { buttonClass } from '../../shared/ui/Button.tsx';
import { Page } from '../../shared/ui/Page.tsx';

/** In place of the content pages when the team writes in Strapi, which has accounts of its own. */
export function StrapiPage({ url }: { url: string }) {
  const { t } = useTranslation();
  return (
    <Page title={t('content.title')} lead={t('strapi.text')}>
      <div>
        <a className={buttonClass('primary')} href={url} target="_blank" rel="noreferrer">
          {t('strapi.open')}
        </a>
      </div>
    </Page>
  );
}
