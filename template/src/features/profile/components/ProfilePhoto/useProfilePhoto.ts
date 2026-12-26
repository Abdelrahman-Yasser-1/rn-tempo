import { useTranslation } from 'react-i18next';

import { useCurrentUser } from '@features/auth';
import { useSetPhotoMutation } from '@features/profile/api/mutations';
import { toast } from '@services/toast/toast';
import { useFileSourceSheet } from '@shared/components';

/** Sharp enough for an avatar on every screen, and small to send. */
const MAX_SIDE = 512;

/** Logic of the photo in the edit form: choosing, sending and removing it. */
export function useProfilePhoto() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const photo = useSetPhotoMutation();
  const sheet = useFileSourceSheet({
    maxSide: MAX_SIDE,
    onPicked: ([file]) => {
      if (file?.base64) {
        photo.mutate(file.base64);
      } else {
        toast.show({ type: 'error', title: t('filePicker.failed') });
      }
    },
  });

  return {
    ...sheet,
    fullName: user ? `${user.firstName} ${user.lastName}` : '',
    image: user?.image ? { uri: user.image } : undefined,
    isBusy: photo.isPending || sheet.isPicking,
    onRemove: () => {
      photo.mutate(null);
    },
  };
}
