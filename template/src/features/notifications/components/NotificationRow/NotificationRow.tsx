import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View, type AccessibilityActionEvent } from 'react-native';

import { SwipeAway } from '@features/notifications/components/SwipeAway';
import { UNDO_BY_EAR_MS } from '@features/notifications/constants';
import { useChangesStore } from '@features/notifications/store/changes.store';
import type { Notification } from '@features/notifications/types';
import { getLinkPath } from '@features/notifications/utils/notificationLinks';
import { Text } from '@shared/components';
import { formatRelativeTime } from '@shared/utils';

import { styles } from './styles';

export type NotificationRowProps = Readonly<{
  notification: Notification;
  language: string;
  /** When the list was loaded; the time in words counts from here. */
  loadedAt: number;
  onPress: (notification: Notification) => void;
  onRemove: (notification: Notification, undoMs?: number) => void;
}>;

const DELETE = 'delete';

/** Sentences, so a screen reader pauses between the parts. */
const toSentences = (parts: readonly string[]) =>
  parts.map((part) => (/[.!?؟…]$/.test(part) ? part : `${part}.`)).join(' ');

/** One message with all of its text, because there is no other screen that shows the rest. */
export const NotificationRow = memo(function NotificationRow({
  notification,
  language,
  loadedAt,
  onPress,
  onRemove,
}: NotificationRowProps) {
  const { t } = useTranslation('notifications');
  const [isPressed, setIsPressed] = useState(false);
  const restores = useChangesStore((state) => state.restores);
  const { id, title, body, read: isRead, link } = notification;

  const sentAt = new Date(notification.createdAt);
  // The clock of this phone may be behind the server.
  const time = formatRelativeTime(sentAt, language, Math.max(loadedAt, sentAt.getTime()));
  const hasAction = !isRead || getLinkPath(link) !== null;
  styles.useVariants({ unread: !isRead, pressed: isPressed && hasAction });

  const onAccessibilityAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    if (nativeEvent.actionName === DELETE) {
      onRemove(notification, UNDO_BY_EAR_MS);
    }
  };

  return (
    <SwipeAway
      itemKey={`${String(id)}-${String(restores)}`}
      onSwipedAway={() => {
        onRemove(notification);
      }}
      testID={`notifications.item-${String(id)}`}
    >
      <Pressable
        accessible
        accessibilityRole={hasAction ? 'button' : undefined}
        accessibilityLabel={toSentences([...(isRead ? [] : [t('row.unread')]), title, body, time])}
        accessibilityActions={[{ name: DELETE, label: t('row.remove') }]}
        onAccessibilityAction={onAccessibilityAction}
        onPress={
          hasAction
            ? () => {
                onPress(notification);
              }
            : undefined
        }
        onPressIn={() => {
          setIsPressed(true);
        }}
        onPressOut={() => {
          setIsPressed(false);
        }}
        style={styles.root}
      >
        <View style={styles.headline}>
          <Text variant={isRead ? 'bodyMedium' : 'bodyStrong'} style={styles.title}>
            {title}
          </Text>
          {!isRead && <View style={styles.dot} />}
        </View>
        <Text variant="bodySmall" color="textSecondary">
          {body}
        </Text>
        <Text variant="caption" color="textSecondary">
          {time}
        </Text>
      </Pressable>
    </SwipeAway>
  );
});
