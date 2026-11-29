import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Popover } from './Popover';
import { Tooltip } from './Tooltip';

function Floating() {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return <><button ref={anchor} onClick={() => { setOpen(true); }}>Open</button><button>Outside</button><Popover open={open} anchorRef={anchor} label="Details" onClose={() => { setOpen(false); }}><button>Inside</button></Popover></>;
}
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
describe('Popover', () => {
  it('AC-1: labels and focuses the opened dialog', async () => { render(<Floating />); await userEvent.click(screen.getByText('Open')); expect(screen.getByRole('dialog')).toHaveAccessibleName('Details'); expect(screen.getByText('Inside')).toHaveFocus(); });
  it('AC-2: Escape closes and restores trigger focus', async () => { render(<Floating />); await userEvent.click(screen.getByText('Open')); await userEvent.keyboard('[Escape]'); expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.getByText('Open')).toHaveFocus(); });
  it('AC-3: outside pointer closes', async () => { render(<Floating />); await userEvent.click(screen.getByText('Open')); fireEvent.pointerDown(screen.getByText('Outside')); expect(screen.queryByRole('dialog')).toBeNull(); });
  it('AC-9: synthetic outside click closes and a real click preserves outside focus', async () => { render(<Floating />); await userEvent.click(screen.getByText('Open')); fireEvent.click(screen.getByText('Outside')); expect(screen.queryByRole('dialog')).toBeNull(); await userEvent.click(screen.getByText('Open')); await userEvent.click(screen.getByText('Outside')); expect(screen.getByText('Outside')).toHaveFocus(); });
  it('AC-4: inside pointer does not close', async () => { render(<Floating />); await userEvent.click(screen.getByText('Open')); fireEvent.pointerDown(screen.getByText('Inside')); expect(screen.getByRole('dialog')).toBeVisible(); });
  it('AC-5: flips above an anchor near the bottom', async () => { vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return this.tagName === 'BUTTON' ? DOMRect.fromRect({ x: 100, y: innerHeight - 10, width: 40, height: 10 }) : DOMRect.fromRect({ width: 120, height: 80 }); }); render(<Floating />); await userEvent.click(screen.getByText('Open')); expect(parseFloat(screen.getByRole('dialog').style.top)).toBe(innerHeight - 90); });
  it('AC-6: clamps against the right viewport edge', async () => { vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: innerWidth - 5, y: 10, width: 100, height: 20 })); render(<Floating />); await userEvent.click(screen.getByText('Open')); expect(parseFloat(screen.getByRole('dialog').style.left)).toBe(innerWidth - 100); });
  it('AC-7: noninteractive content focuses the container and returns on unmount', () => { const anchor = { current: document.createElement('button') }; document.body.append(anchor.current); anchor.current.focus(); const view = render(<Popover open anchorRef={anchor} label="Info" onClose={() => undefined}>Text</Popover>); expect(screen.getByRole('dialog')).toHaveFocus(); view.unmount(); expect(anchor.current).toHaveFocus(); anchor.current.remove(); });
  it('AC-8: Tab leaving closes without stealing the next focus', async () => { render(<Floating />); await userEvent.click(screen.getByText('Open')); fireEvent.blur(screen.getByRole('dialog'), { relatedTarget: screen.getByText('Outside') }); expect(screen.queryByRole('dialog')).toBeNull(); });
});
describe('Tooltip', () => {
  it('AC-1: is hidden until its delay expires', () => { vi.useFakeTimers(); render(<Tooltip text="Help" delay={400}><button>Target</button></Tooltip>); fireEvent.mouseEnter(screen.getByText('Target').parentElement as HTMLElement); act(() => { vi.advanceTimersByTime(399); }); expect(screen.queryByRole('tooltip')).toBeNull(); act(() => { vi.advanceTimersByTime(1); }); expect(screen.getByRole('tooltip')).toHaveTextContent('Help'); });
  it('AC-2: keyboard focus shows immediately and describes its target', async () => { render(<Tooltip text="Help"><button>Target</button></Tooltip>); await userEvent.tab(); expect(screen.getByRole('button')).toHaveAccessibleDescription('Help'); });
  it('AC-3: blur hides and removes its description', async () => { render(<Tooltip text="Help"><button>Target</button></Tooltip>); await userEvent.tab(); await userEvent.tab(); expect(screen.queryByRole('tooltip')).toBeNull(); expect(screen.getByRole('button')).not.toHaveAttribute('aria-describedby'); });
  it('AC-4: Escape hides while keeping focus', async () => { render(<Tooltip text="Help"><button>Target</button></Tooltip>); await userEvent.tab(); await userEvent.keyboard('[Escape]'); expect(screen.queryByRole('tooltip')).toBeNull(); expect(screen.getByRole('button')).toHaveFocus(); });
  it('AC-5: disabled reason is keyboard reachable', async () => { render(<Tooltip text="Help" disabledReason="Requires a project"><button disabled>Run</button></Tooltip>); await userEvent.tab(); expect(screen.getByRole('tooltip')).toHaveTextContent('Requires a project'); expect(document.activeElement).toHaveAccessibleDescription('Requires a project'); expect(document.activeElement).toHaveAccessibleName('Run'); });
  it('AC-6: pending hover is cancelled on leave', () => { vi.useFakeTimers(); render(<Tooltip text="Help"><button>Target</button></Tooltip>); const wrapper = screen.getByText('Target').parentElement as HTMLElement; fireEvent.mouseEnter(wrapper); fireEvent.mouseLeave(wrapper); act(() => { vi.advanceTimersByTime(1000); }); expect(screen.queryByRole('tooltip')).toBeNull(); });
  it('AC-7: pointer leaving does not hide a focused tooltip', async () => { render(<Tooltip text="Help"><button>Target</button></Tooltip>); await userEvent.tab(); fireEvent.mouseLeave(screen.getByText('Target').parentElement as HTMLElement); expect(screen.getByRole('tooltip')).toBeVisible(); });
  it('AC-9: unmount clears a pending timer', () => { vi.useFakeTimers(); const view = render(<Tooltip text="Help"><button>Target</button></Tooltip>); fireEvent.mouseEnter(screen.getByText('Target').parentElement as HTMLElement); view.unmount(); expect(vi.getTimerCount()).toBe(0); });
  it('AC-8: preserves an existing description', async () => { render(<><span id="existing">Existing</span><Tooltip text="Help"><button aria-describedby="existing">Target</button></Tooltip></>); await userEvent.tab(); expect(screen.getByRole('button')).toHaveAccessibleDescription('Existing Help'); });
});
