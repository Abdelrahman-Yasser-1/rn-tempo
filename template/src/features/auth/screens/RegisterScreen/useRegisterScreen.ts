import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useRegisterMutation } from '@features/auth/api/mutations';
import { RegisterRequestSchema, type RegisterRequest } from '@features/auth/api/schemas';
import type { AuthStackParamList } from '@navigation/types';
import { getErrorMessageKey, isFieldRefused } from '@services/http/errors';

/** What only one account can have. */
const UNIQUE_FIELDS = ['username', 'email'] as const;

/** Logic of the register screen: form, submit, error mapping and the hand-off to OTP. */
export function useRegisterScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList, 'Register'>>();
  const { t } = useTranslation('auth');
  const register = useRegisterMutation();
  const { control, handleSubmit, setError } = useForm<RegisterRequest>({
    resolver: zodResolver(RegisterRequestSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const submit = handleSubmit((values) => {
    register.mutate(values, {
      onSuccess: () => {
        navigation.navigate('Otp', { target: values.email, purpose: 'register' });
      },
      onError: (error) => {
        for (const field of UNIQUE_FIELDS) {
          if (isFieldRefused(error, field)) {
            setError(field, { message: `${field}.taken` });
          }
        }
      },
    });
  });

  const onSubmit = () => {
    void submit();
  };

  const registerError: unknown = register.error;
  const isTaken = UNIQUE_FIELDS.some((field) => isFieldRefused(registerError, field));
  const errorMessage =
    registerError === null || isTaken
      ? undefined
      : t(getErrorMessageKey(registerError), { ns: 'errors' });

  return {
    control,
    errorMessage,
    isPending: register.isPending,
    onSubmit,
    onBack: navigation.goBack,
  };
}
