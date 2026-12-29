import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  MESSAGE_COUNTER_FROM,
  MESSAGE_MAX_LENGTH,
  TOPICS,
  type Topic,
} from '@features/help/constants';
import {
  Button,
  Dialog,
  FormError,
  FormRadioGroup,
  FormTextArea,
  Header,
  Radio,
  Screen,
  Text,
} from '@shared/components';
import { leftToRight } from '@shared/utils';

import { styles } from './styles';
import { useContactScreen } from './useContactScreen';

const MESSAGE_LINES = 6;

// t('contact.topics.account', { ns: 'help', defaultValue: 'My account' })
// t('contact.topics.bug', { ns: 'help', defaultValue: "Something doesn't work" })
// t('contact.topics.idea', { ns: 'help', defaultValue: 'An idea' })
// t('contact.topics.other', { ns: 'help', defaultValue: 'Something else' })
const TOPIC_LABELS = {
  account: 'contact.topics.account',
  bug: 'contact.topics.bug',
  idea: 'contact.topics.idea',
  other: 'contact.topics.other',
} as const satisfies Record<Topic, ParseKeys<'help'>>;

export function ContactScreen() {
  const { t } = useTranslation('help');
  const vm = useContactScreen();

  return (
    <Screen
      preset="scroll"
      keyboardAware
      contentContainerStyle={styles.content}
      header={<Header title={t('contact.title')} onBack={vm.onBack} testID="contact.header" />}
      footer={{
        main: (
          <Button
            title={t('contact.send')}
            fullWidth
            loading={vm.isPending}
            onPress={vm.onSubmit}
            testID="contact.send-button"
          />
        ),
      }}
      testID="contact-screen"
    >
      <View style={styles.body}>
        <Text color="textSecondary">
          {vm.email === undefined
            ? t('contact.receiverNoEmail')
            : t('contact.receiver', { email: leftToRight(vm.email) })}
        </Text>
        <FormRadioGroup
          control={vm.control}
          name="topic"
          label={t('contact.topic')}
          disabled={vm.isPending}
          testID="contact.topic"
        >
          {TOPICS.map((topic) => (
            <Radio
              key={topic}
              value={topic}
              label={t(TOPIC_LABELS[topic])}
              testID={`contact.topic-${topic}`}
            />
          ))}
        </FormRadioGroup>
        <FormTextArea
          control={vm.control}
          name="message"
          label={t('contact.message')}
          maxLength={MESSAGE_MAX_LENGTH}
          counterFrom={MESSAGE_COUNTER_FROM}
          numberOfLines={MESSAGE_LINES}
          disabled={vm.isPending}
          testID="contact.message-input"
        />
        <FormError message={vm.errorMessage} testID="contact.error" />
      </View>
      <Dialog
        visible={vm.isLeaveVisible}
        title={t('contact.leave.title')}
        message={t('contact.leave.message')}
        confirmLabel={t('contact.leave.confirm')}
        cancelLabel={t('contact.leave.stay')}
        destructive
        onConfirm={vm.onLeave}
        onCancel={vm.onStay}
        testID="contact.leave-dialog"
      />
    </Screen>
  );
}
