import { useTranslation } from 'react-i18next';

import { Dialog } from '@shared/components';

import { useUpdateNotice } from './useUpdateNotice';

/** Tells once about each newer version. A version that is too old is stopped by `versionGate`. */
export function UpdateNotice() {
  const { t } = useTranslation('app');
  const vm = useUpdateNotice();

  return (
    <Dialog
      visible={vm.isVisible}
      title={t('updateNotice.title')}
      message={t('updateNotice.message', { version: vm.version })}
      confirmLabel={t('updateNotice.update')}
      cancelLabel={t('updateNotice.later')}
      onConfirm={vm.onUpdate}
      onCancel={vm.onLater}
      testID="update-notice"
    />
  );
}
