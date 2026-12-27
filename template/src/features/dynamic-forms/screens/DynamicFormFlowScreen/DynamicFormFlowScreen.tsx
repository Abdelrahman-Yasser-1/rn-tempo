import { useTranslation } from 'react-i18next';

import type { RootStackParamList } from '@navigation/types';
import { ErrorState, Header, Screen } from '@shared/components';
import { FormFlow } from '@shared/components/DynamicForm';

import { styles } from './styles';
import { useDynamicFormFlowScreen } from './useDynamicFormFlowScreen';

type DynamicFormFlowScreenProps = Readonly<{
  route: { params: RootStackParamList['DynamicFormFlow'] };
}>;

/** Opens a flow by id: `navigate('DynamicFormFlow', { flowId })`. The flows are listed in `utils/flows.ts`. */
export function DynamicFormFlowScreen({ route }: DynamicFormFlowScreenProps) {
  const { t } = useTranslation();
  const vm = useDynamicFormFlowScreen(route);

  return (
    <Screen
      preset="scroll"
      keyboardAware
      contentContainerStyle={styles.content}
      header={
        <Header
          title={t('formBuilder.flow.header')}
          onBack={vm.onBack}
          testID="dynamic-form-flow.header"
        />
      }
      testID="dynamic-form-flow-screen"
    >
      {vm.flow ? (
        <FormFlow flow={vm.flow} onSubmit={vm.onSubmit} />
      ) : (
        <ErrorState
          animated
          title={t('formBuilder.flow.header')}
          message={t('formBuilder.flow.unknown')}
          testID="dynamic-form-flow.unknown"
        />
      )}
    </Screen>
  );
}
