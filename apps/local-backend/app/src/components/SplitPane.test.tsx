import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SplitPane } from './SplitPane';

function setup(orientation: 'horizontal' | 'vertical' = 'horizontal', size = 50) {
  const change = vi.fn(); const persist = vi.fn();
  render(<SplitPane label="Resize panes" orientation={orientation} size={size} minSize={20} maxSize={80} defaultSize={40} onChange={change} onPersist={persist} first={<button>First</button>} second={<button>Second</button>} />);
  return { separator: screen.getByRole('separator'), change, persist };
}
describe('SplitPane', () => {
  it('AC-1: describes its value and separator orientation', () => { const { separator } = setup(); expect(separator).toHaveAttribute('aria-valuenow', '50'); expect(separator).toHaveAttribute('aria-valuemin', '20'); expect(separator).toHaveAttribute('aria-valuemax', '80'); expect(separator).toHaveAttribute('aria-orientation', 'vertical'); expect(separator).toHaveAccessibleName('Resize panes'); });
  it('AC-2: keyboard resize persists the new percentage', async () => { const { separator, change, persist } = setup(); separator.focus(); await userEvent.keyboard('[ArrowRight]'); expect(change).toHaveBeenCalledWith(51); expect(persist).toHaveBeenCalledWith(51); });
  it('AC-3: Home and End honor both minimum sizes', async () => { const { separator, change } = setup(); separator.focus(); await userEvent.keyboard('[Home][End]'); expect(change.mock.calls).toEqual([[20], [80]]); });
  it('AC-4: clamps arrow increments at the maximum', async () => { const { separator, change } = setup('horizontal', 80); separator.focus(); await userEvent.keyboard('[ArrowRight]'); expect(change).toHaveBeenCalledWith(80); });
  it('AC-5: vertical layout uses up/down and ignores left/right', async () => { const { separator, change } = setup('vertical'); expect(separator).toHaveAttribute('aria-orientation', 'horizontal'); separator.focus(); await userEvent.keyboard('[ArrowLeft][ArrowDown]'); expect(change.mock.calls).toEqual([[51]]); });
  it('AC-6: double click resets and persists', () => { const { separator, change, persist } = setup(); fireEvent.doubleClick(separator); expect(change).toHaveBeenCalledWith(40); expect(persist).toHaveBeenCalledWith(40); });
  it('AC-7: dragging computes size from container and persists only on release', () => { const { separator, change, persist } = setup(); vi.spyOn(separator.parentElement as HTMLElement, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 10, width: 200, height: 100 })); fireEvent.pointerDown(separator, { button: 0, clientX: 110 }); fireEvent.pointerMove(window, { clientX: 150 }); expect(change).toHaveBeenCalledWith(70); expect(persist).not.toHaveBeenCalled(); fireEvent.pointerUp(window); expect(persist).toHaveBeenCalledWith(70); });
  it('AC-9: Enter resets by keyboard', async () => { const { separator, change, persist } = setup(); separator.focus(); await userEvent.keyboard('[Enter]'); expect(change).toHaveBeenCalledWith(40); expect(persist).toHaveBeenCalledWith(40); });
  it('AC-10: pointer cancellation restores the original size without persisting', () => { const { separator, change, persist } = setup(); vi.spyOn(separator.parentElement as HTMLElement, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 100, height: 100 })); fireEvent.pointerDown(separator, { button: 0 }); fireEvent.pointerMove(window, { clientX: 70 }); fireEvent.pointerCancel(window); expect(change).toHaveBeenLastCalledWith(50); expect(persist).not.toHaveBeenCalled(); });
  it('AC-11: ignores unrelated keyboard and secondary mouse button', async () => { const { separator, change } = setup(); separator.focus(); await userEvent.keyboard('[PageDown]'); fireEvent.pointerDown(separator, { button: 2 }); fireEvent.pointerMove(window, { clientX: 70 }); expect(change).not.toHaveBeenCalled(); });
  it('AC-12: invalid sizes produce bounded numeric ARIA values', () => { const { separator } = setup('horizontal', Number.NaN); expect(separator).toHaveAttribute('aria-valuenow', '50'); });
  it('AC-8: zero-sized containers ignore drag without NaN', () => { const { separator, change } = setup(); fireEvent.pointerDown(separator, { button: 0 }); fireEvent.pointerMove(window, { clientX: 100 }); expect(change).not.toHaveBeenCalled(); });
});
