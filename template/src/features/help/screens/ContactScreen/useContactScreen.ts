import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation, usePreventRemove, type NavigationAction } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useCurrentUser } from '@features/auth';
import { useSendMessageMutation } from '@features/help/api/mutations';
import { ContactSchema, type ContactMessage } from '@features/help/api/schemas';
import type { SettingsStackParamList } from '@navigation/types';
import { ApiError, getErrorMessageKey } from '@services/http/errors';

const TOO_MANY_REQUESTS = 429;
const SECONDS_PER_MINUTE = 60;

/** Logic of the contact form: sending, what went wrong, and the question before a text is lost. */
export function useContactScreen() {
  const { t } = useTranslation(['help', 'errors']);
  const navigation = useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'Contact'>>();
  const email = useCurrentUser()?.email;
  const { mutate, isPending, isSuccess, error } = useSendMessageMutation();
  const { control, handleSubmit } = useForm<ContactMessage>({
    resolver: zodResolver(ContactSchema),
    defaultValues: { message: '' },
  });
  const hasUnsentText = useWatch({ control, name: 'message' }).trim() !== '' && !isSuccess;
  /** What the person did to leave. It waits for the answer in the dialog. */
  const [leaving, setLeaving] = useState<NavigationAction>();

  usePreventRemove(hasUnsentText, ({ data }) => {
    setLeaving(data.action);
  });

  // Not in `onSuccess`: the text only stops being "unsent" with the render after it.
  useEffect(() => {
    if (isSuccess) {
      navigation.goBack();
    }
  }, [isSuccess, navigation]);

  const submit = handleSubmit((values) => {
    mutate(values);
  });

  const toErrorMessage = (cause: Error) => {
    if (!(cause instanceof ApiError) || cause.status !== TOO_MANY_REQUESTS) {
      return t(getErrorMessageKey(cause), { ns: 'errors' });
    }
    return cause.retryAfterSec === undefined
      ? t('contact.tooManyLater')
      : t('contact.tooMany', {
          count: Math.max(1, Math.ceil(cause.retryAfterSec / SECONDS_PER_MINUTE)),
        });
  };

  return {
    control,
    email,
    errorMessage: error === null ? undefined : toErrorMessage(error),
    isPending,
    isLeaveVisible: leaving !== undefined && !isSuccess,
    onSubmit: () => {
      void submit();
    },
    onStay: () => {
      setLeaving(undefined);
    },
    onLeave: () => {
      if (leaving !== undefined) {
        navigation.dispatch(leaving);
      }
    },
    onBack: navigation.goBack,
  };
}
