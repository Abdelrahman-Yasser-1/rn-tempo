import { useContext, useRef, useState } from 'react';
import { Popover } from '../components/Popover';
import { GuideContext } from './context';
import './guide.css';
export function HelpIcon({ text, page }: Readonly<{ text: string; page?: string }>) {
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<Element>();
  const anchor = useRef<HTMLSpanElement>(null);
  const showPage = useContext(GuideContext);
  // Hints also live inside implicit form labels. A labelable native button would steal the label from the field.
  return <>
    <span ref={anchor} role="button" tabIndex={0} className="guide-help-icon" aria-label={text} aria-haspopup="dialog" aria-expanded={open} onClick={(event) => { event.preventDefault();
      setContainer(event.currentTarget.closest('[role="dialog"]') ?? document.body);
      setOpen(!open); }} onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault();
      setContainer(event.currentTarget.closest('[role="dialog"]') ?? document.body);
      setOpen(!open); }
    }}>?</span>
    <Popover container={container} open={open} anchorRef={anchor} label="Help" onClose={() => { setOpen(false); }}>
      <p>{text}</p>
      {page && <button type="button" className="link" onClick={() => {
        setOpen(false);
        // Restore the opener before the next modal captures it.
        anchor.current?.focus();
        showPage(page);
      }}>Learn more</button>}
    </Popover>
  </>;
}
