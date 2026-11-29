import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConfirmDialog } from './ConfirmDialog';
import { ToastProvider, useToast } from './Toast';

function Notices({ duration = 1000, maxVisible = 1, undo = () => undefined }: { duration?: number; maxVisible?: number; undo?: () => void }) {
  return <ToastProvider label="Notifications" dismissLabel="Dismiss" maxVisible={maxVisible}><Sender duration={duration} undo={undo} /></ToastProvider>;
}
function Sender({ duration, undo }: { duration: number; undo: () => void }) {
  const { addToast } = useToast();
  return <><button onClick={() => { addToast({ message: 'Saved', duration, undo: { label: 'Undo', onClick: undo } }); }}>Save</button>
    <button onClick={() => { addToast({ message: 'Failed', tone: 'error', duration }); }}>Fail</button></>;
}
afterEach(() => { vi.useRealTimers(); });
function QueueControls() {
  const { addToast, dismissToast } = useToast();
  const pending = useRef<number | undefined>(undefined);
  return <><button onClick={() => { addToast({ message: 'First', duration: 0 }); pending.current = addToast({ message: 'Queued', duration: 0 }); }}>Queue</button>
    <button onClick={() => { if (pending.current !== undefined) dismissToast(pending.current); }}>Remove queued</button></>;
}
describe('Toast', () => {
  it('AC-1: announces ordinary messages politely', () => { render(<Notices />); fireEvent.click(screen.getByText('Save')); expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite'); });
  it('AC-2: announces errors assertively', () => { render(<Notices />); fireEvent.click(screen.getByText('Fail')); expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive'); });
  it('AC-3: queues and promotes messages only after a visible toast closes', () => { render(<Notices />); fireEvent.click(screen.getByText('Save')); fireEvent.click(screen.getByText('Fail')); expect(screen.queryByText('Failed')).toBeNull(); fireEvent.click(screen.getByLabelText('Dismiss')); expect(screen.getByText('Failed')).toBeVisible(); });
  it('AC-4: starts the full duration when a queued toast becomes visible', () => { vi.useFakeTimers(); render(<Notices />); fireEvent.click(screen.getByText('Save')); fireEvent.click(screen.getByText('Fail')); act(() => { vi.advanceTimersByTime(1000); }); expect(screen.getByText('Failed')).toBeVisible(); act(() => { vi.advanceTimersByTime(999); }); expect(screen.getByText('Failed')).toBeVisible(); act(() => { vi.advanceTimersByTime(1); }); expect(screen.queryByText('Failed')).toBeNull(); });
  it('AC-5: preserves remaining time while hovered', () => { vi.useFakeTimers(); render(<Notices />); fireEvent.click(screen.getByText('Save')); act(() => { vi.advanceTimersByTime(400); }); const toast = screen.getByRole('status'); fireEvent.mouseEnter(toast); act(() => { vi.advanceTimersByTime(2000); }); fireEvent.mouseLeave(toast); act(() => { vi.advanceTimersByTime(599); }); expect(toast).toBeVisible(); act(() => { vi.advanceTimersByTime(1); }); expect(toast).not.toBeInTheDocument(); });
  it('AC-6: focus pause survives pointer leaving and resumes on blur', () => { vi.useFakeTimers(); render(<Notices />); fireEvent.click(screen.getByText('Save')); const toast = screen.getByRole('status'); fireEvent.mouseEnter(toast); act(() => { screen.getByText('Undo').focus(); }); fireEvent.mouseLeave(toast); act(() => { vi.advanceTimersByTime(2000); }); expect(toast).toBeVisible(); act(() => { screen.getByText('Save').focus(); vi.advanceTimersByTime(1000); }); expect(toast).not.toBeInTheDocument(); });
  it('AC-7: Undo executes once, dismisses, and returns focus', async () => { const undo = vi.fn(); render(<Notices undo={undo} />); await userEvent.click(screen.getByText('Save')); await userEvent.tab(); await userEvent.tab(); await userEvent.keyboard('[Enter]'); expect(undo).toHaveBeenCalledOnce(); expect(screen.queryByRole('status')).toBeNull(); expect(screen.getByText('Save')).toHaveFocus(); });
  it('AC-9: queued messages can be dismissed by ID without promotion', () => { render(<ToastProvider label="Notifications" dismissLabel="Dismiss" maxVisible={1}><QueueControls /></ToastProvider>); fireEvent.click(screen.getByText('Queue')); fireEvent.click(screen.getByText('Remove queued')); fireEvent.click(screen.getByLabelText('Dismiss')); expect(screen.queryByRole('status')).toBeNull(); });
  it('AC-10: Escape on a focused toast closes only that toast', () => { render(<Notices maxVisible={2} duration={0} />); fireEvent.click(screen.getByText('Save')); fireEvent.click(screen.getByText('Fail')); act(() => { screen.getByText('Undo').focus(); }); fireEvent.keyDown(screen.getByText('Undo'), { key: 'Escape' }); expect(screen.queryByText('Saved')).toBeNull(); expect(screen.getByText('Failed')).toBeVisible(); });
  it('AC-11: unmount clears dismissal timers', () => { vi.useFakeTimers(); const view = render(<Notices />); fireEvent.click(screen.getByText('Save')); expect(vi.getTimerCount()).toBe(1); view.unmount(); expect(vi.getTimerCount()).toBe(0); });
  it('AC-12: zero visible capacity still allows a dismissible notification', () => { render(<Notices maxVisible={0} duration={0} />); fireEvent.click(screen.getByText('Save')); expect(screen.getByText('Saved')).toBeVisible(); fireEvent.click(screen.getByLabelText('Dismiss')); expect(screen.queryByRole('status')).toBeNull(); });
  it('AC-8: Escape dismisses the latest toast and respects max visible', () => { render(<Notices maxVisible={2} duration={0} />); fireEvent.click(screen.getByText('Save')); fireEvent.click(screen.getByText('Fail')); expect(screen.getAllByLabelText('Dismiss')).toHaveLength(2); fireEvent.keyDown(document, { key: 'Escape' }); expect(screen.queryByText('Failed')).toBeNull(); expect(screen.getByText('Saved')).toBeVisible(); });
});
function Confirmation({ danger = false, confirm = () => undefined, cancel = () => undefined }: { danger?: boolean; confirm?: () => void; cancel?: () => void }) {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => { setOpen(true); }}>Open</button><button>Outside</button><ConfirmDialog open={open} title="Delete item" description="Cannot be recovered" confirmLabel="Delete" cancelLabel="Cancel" danger={danger} onConfirm={() => { confirm(); setOpen(false); }} onCancel={() => { cancel(); setOpen(false); }} /></>;
}
describe('ConfirmDialog', () => {
  it('AC-1: names and describes a modal alertdialog', async () => { render(<Confirmation />); await userEvent.click(screen.getByText('Open')); expect(screen.getByRole('alertdialog')).toHaveAccessibleName('Delete item'); expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('Cannot be recovered'); expect(screen.getByRole('alertdialog')).toHaveAttribute('aria-modal', 'true'); });
  it('AC-2: initially focuses the safe cancel action', async () => { render(<Confirmation danger />); await userEvent.click(screen.getByText('Open')); expect(screen.getByText('Cancel')).toHaveFocus(); });
  it('AC-3: wraps Tab at the end', async () => { render(<Confirmation />); await userEvent.click(screen.getByText('Open')); await userEvent.tab(); expect(screen.getByText('Delete')).toHaveFocus(); await userEvent.tab(); expect(screen.getByText('Cancel')).toHaveFocus(); });
  it('AC-4: wraps Shift+Tab at the beginning', async () => { render(<Confirmation />); await userEvent.click(screen.getByText('Open')); await userEvent.tab({ shift: true }); expect(screen.getByText('Delete')).toHaveFocus(); });
  it('AC-5: Escape cancels once and returns focus', async () => { const cancel = vi.fn(); render(<Confirmation cancel={cancel} />); await userEvent.click(screen.getByText('Open')); await userEvent.keyboard('[Escape]'); expect(cancel).toHaveBeenCalledOnce(); expect(screen.getByText('Open')).toHaveFocus(); });
  it('AC-6: keyboard confirm runs only confirm and returns focus', async () => { const confirm = vi.fn(); const cancel = vi.fn(); render(<Confirmation confirm={confirm} cancel={cancel} />); await userEvent.click(screen.getByText('Open')); await userEvent.tab(); await userEvent.keyboard('[Enter]'); expect(confirm).toHaveBeenCalledOnce(); expect(cancel).not.toHaveBeenCalled(); expect(screen.getByText('Open')).toHaveFocus(); });
  it('AC-7: cancel button closes without confirming', async () => { const confirm = vi.fn(); render(<Confirmation confirm={confirm} />); await userEvent.click(screen.getByText('Open')); await userEvent.click(screen.getByText('Cancel')); expect(confirm).not.toHaveBeenCalled(); expect(screen.queryByRole('alertdialog')).toBeNull(); });
  it('AC-9: closed dialogs neither render nor move focus', () => { render(<Confirmation />); screen.getByText('Open').focus(); expect(screen.queryByRole('alertdialog')).toBeNull(); expect(screen.getByText('Open')).toHaveFocus(); });
  it('AC-10: clicking the backdrop does not accept or discard', async () => { const confirm = vi.fn(); const cancel = vi.fn(); render(<Confirmation confirm={confirm} cancel={cancel} />); await userEvent.click(screen.getByText('Open')); fireEvent.click(screen.getByRole('alertdialog').parentElement as HTMLElement); expect(confirm).not.toHaveBeenCalled(); expect(cancel).not.toHaveBeenCalled(); expect(screen.getByRole('alertdialog')).toBeVisible(); });
  it('AC-11: a removed opener is safe on dialog unmount', () => { const opener = document.createElement('button'); document.body.append(opener); opener.focus(); const view = render(<ConfirmDialog open title="Confirm" description="Check" confirmLabel="Yes" cancelLabel="No" onConfirm={() => undefined} onCancel={() => undefined} />); opener.remove(); view.unmount(); expect(document.activeElement).toBe(document.body); });
  it('AC-8: danger is styled and external focus is contained', async () => { render(<Confirmation danger />); await userEvent.click(screen.getByText('Open')); expect(screen.getByText('Delete')).toHaveClass('md-confirm-danger'); act(() => { screen.getByText('Outside').focus(); }); expect(screen.getByText('Cancel')).toHaveFocus(); });
});
