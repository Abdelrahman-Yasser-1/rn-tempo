import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { useRef, type RefObject } from 'react';

/**
 * A mutation that runs once at a time. A second submit (keyboard and button, a double tap) can come
 * before React shows the button as busy. Mutations that exclude each other pass the same `sharedLock`.
 */
export function useSingleMutation<Data, Failure = Error, Values = void, Context = unknown>(
  options: UseMutationOptions<Data, Failure, Values, Context>,
  sharedLock?: RefObject<boolean>,
) {
  const ownRef = useRef(false);
  const lockRef = sharedLock ?? ownRef;
  const mutation = useMutation(options);
  const mutate: typeof mutation.mutate = (...args) => {
    if (lockRef.current) {
      return;
    }
    lockRef.current = true;
    const open = () => {
      lockRef.current = false;
    };
    // `mutation.error` has the failure. The lock opens even when the screen is gone.
    void mutation.mutateAsync(...args).then(open, open);
  };
  return { ...mutation, mutate };
}
