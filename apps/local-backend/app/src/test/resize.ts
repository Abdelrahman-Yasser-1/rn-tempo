import { vi } from 'vitest';

/** Stubs ResizeObserver so every element it watches reports `width`; undo it with `vi.unstubAllGlobals()`. */
export function observeWidth(width: number): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly report: ResizeObserverCallback;
      constructor(report: ResizeObserverCallback) {
        this.report = report;
      }
      observe(target: Element) {
        this.report([{ target, contentRect: { width } } as unknown as ResizeObserverEntry], this);
      }
      unobserve() {
        /* Nothing to stop. */
      }
      disconnect() {
        /* Nothing to stop. */
      }
    },
  );
}
