import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { GuideContent } from './GuideContent';
import { guidePages, pageFor, type GuideScreen } from './index';
import './guide.css';
export const SCREEN_TITLES: Record<GuideScreen, string> = { home: 'Home', endpoints: 'Endpoints', data: 'Data', requests: 'Requests', traffic: 'Traffic', settings: 'Settings', connect: 'Connect' };
/** The guide as a dialog, for help opened from inside another dialog (Connect). Everywhere else it is the Guide panel. */
export function HelpSheet({ screen, pageId, onClose }: Readonly<{ screen: GuideScreen; pageId?: string; onClose: () => void }>) {
  const [selected, setSelected] = useState(pageId);
  const page = guidePages().find(entry => entry.id === selected) ?? pageFor(screen);
  return <Modal title={`Help: ${SCREEN_TITLES[screen]}`} onClose={onClose} sheet>
    <GuideContent page={page} onChoose={setSelected} />
  </Modal>;
}
