import { LockCover } from '@features/app-lock/components/LockCover';
import { LockScreen } from '@features/app-lock/components/LockScreen';

import { useAppLock } from './useAppLock';

/** Mount it once, beside the navigator. It draws nothing until the app is left or locked. */
export function AppLock() {
  const { isShown, isLocked } = useAppLock();

  return (
    <LockCover visible={isShown}>
      <LockScreen plain={!isLocked} />
    </LockCover>
  );
}
