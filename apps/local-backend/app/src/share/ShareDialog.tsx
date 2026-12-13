import type { BackendStatus } from '../api/types';
import { Modal } from '../ui/Modal';
import { SharePanel } from './SharePanel';

/** Share a link, opened from the backend's menus, the Backend menu and Search (T17.I3). */
export function ShareDialog({ backend, onClose }: { backend: BackendStatus; onClose: () => void }) {
  return (
    <Modal title={`Share ${backend.name}`} onClose={onClose}>
      <SharePanel backend={backend} />
    </Modal>
  );
}
