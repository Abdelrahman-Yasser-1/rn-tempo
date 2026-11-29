import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Backend } from '../api/client';
import type { MenuModel } from './menu';

/** Register events before installing accelerators. Queue updates so older IPC cannot win. */
export function useNativeMenu(
  api: Backend,
  model: MenuModel,
  run: (id: string) => void,
  onError: (error: unknown) => void,
): boolean {
  const [readyApi, setReadyApi] = useState<Backend | null>(null);
  const [installedApi, setInstalledApi] = useState<Backend | null>(null);
  const queue = useRef(Promise.resolve());
  const onCommand = useEffectEvent(run);
  const report = useEffectEvent(onError);
  const serialized = JSON.stringify(model);
  useEffect(() => {
    if (api.capabilities.mode !== 'desktop' || !api.onMenuCommand || !api.setMenu) return;
    const lifetime = new AbortController();
    let unlisten: (() => void) | undefined;
    void api
      .onMenuCommand((id) => {
        if (!lifetime.signal.aborted) onCommand(id);
      })
      .then((cleanup) => {
        if (lifetime.signal.aborted) cleanup();
        else {
          unlisten = cleanup;
          setReadyApi(api);
        }
      })
      .catch((error: unknown) => {
        if (!lifetime.signal.aborted) report(error);
      });
    return () => {
      lifetime.abort();
      unlisten?.();
    };
  }, [api]);
  useEffect(() => {
    const setMenu = api.setMenu;
    if (readyApi !== api || !setMenu) return;
    const update = new AbortController();
    const isCurrent = () => !update.signal.aborted;
    queue.current = queue.current
      .then(async () => {
        if (!isCurrent()) return;
        await setMenu(JSON.parse(serialized) as MenuModel);
        if (isCurrent()) setInstalledApi(api);
      })
      .catch((error: unknown) => {
        if (isCurrent()) report(error);
      });
    return () => {
      update.abort();
    };
  }, [api, serialized, readyApi]);
  return installedApi === api;
}
