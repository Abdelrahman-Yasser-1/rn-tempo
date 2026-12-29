import type { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

import { AuthLayout } from '@features/auth/components/AuthLayout';
import { OTP_LENGTH } from '@features/auth/constants';
import type { AuthStackParamList } from '@navigation/types';
import { Button, Loader, OtpInput } from '@shared/components';

import { useOtpScreen } from './useOtpScreen';

type OtpScreenProps = Readonly<{ route: RouteProp<AuthStackParamList, 'Otp'> }>;

export function OtpScreen({ route }: OtpScreenProps) {
  const { t } = useTranslation('auth');
  const vm = useOtpScreen(route);

  if (!vm.isValid) {
    return null;
  }

  return (
    <AuthLayout
      onBack={vm.onBack}
      title={t('otp.title')}
      subtitle={t('otp.subtitle', { target: vm.maskedTarget })}
      testID="otp-screen"
    >
      <OtpInput
        value={vm.code}
        onChangeText={vm.onChangeCode}
        onComplete={vm.onComplete}
        length={OTP_LENGTH}
        autoFocus
        disabled={vm.isVerifying || vm.isResending}
        errorText={vm.errorMessage}
        testID="otp.input"
      />
      {vm.isVerifying && <Loader size="sm" />}
      {vm.onRetry && (
        <Button
          title={t('errorState.retry', { ns: 'common' })}
          onPress={vm.onRetry}
          testID="otp.retry-button"
        />
      )}
      <Button
        variant="secondary"
        size="sm"
        title={
          vm.isCooldownRunning
            ? t('otp.resendIn', { seconds: vm.cooldownRemaining })
            : t('otp.resend')
        }
        disabled={vm.isCooldownRunning || vm.isVerifying}
        loading={vm.isResending}
        onPress={vm.onResend}
        testID="otp.resend-button"
      />
    </AuthLayout>
  );
}
