import { act } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { renderHookWithProviders } from '@test-utils/renderWithProviders';

import { useFrameRate } from './useFrameRate';

const FRAME_MS = 20;
const RATE = 1000 / FRAME_MS;

/** Everyone who listens for the app going to the background. The query client does so too. */
const appStateListeners = new Set<(status: AppStateStatus) => void>();
let requestFrame: jest.SpiedFunction<typeof requestAnimationFrame>;

beforeEach(() => {
  jest.useFakeTimers();
  requestFrame = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    const draw = () => {
      callback(Date.now());
    };
    return Number(setTimeout(draw, FRAME_MS));
  });
  jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((request) => {
    clearTimeout(request);
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
    if (type === 'change') {
      appStateListeners.add(listener);
    }
    return {
      remove: () => {
        appStateListeners.delete(listener);
      },
    };
  });
});

afterEach(() => {
  appStateListeners.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function wait(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

async function become(status: AppStateStatus) {
  await act(() => {
    for (const listener of appStateListeners) {
      listener(status);
    }
    return Promise.resolve();
  });
}

describe('useFrameRate', () => {
  it('has no numbers before the first second is over', async () => {
    const { result } = await renderHookWithProviders(() => useFrameRate());

    await wait(500);

    expect(result.current.ui).toBeNull();
    expect(result.current.js).toBeNull();
  });

  it('AC-M-4: measures the UI thread and the JS thread', async () => {
    const { result } = await renderHookWithProviders(() => useFrameRate());

    await wait(1100);

    for (const reading of [result.current.ui, result.current.js]) {
      expect(reading?.now).toBeCloseTo(RATE, 1);
      expect(reading?.average).toBeCloseTo(RATE, 1);
      expect(reading?.worst).toBeCloseTo(RATE, 1);
    }
  });

  it('AC-M-4: does not count the time in the background as a freeze', async () => {
    const { result } = await renderHookWithProviders(() => useFrameRate());
    await wait(1100);

    await become('background');
    requestFrame.mockClear();
    await wait(30_000);
    expect(requestFrame).not.toHaveBeenCalled();
    await become('active');
    await wait(1100);

    expect(result.current.ui?.worst).toBeCloseTo(RATE, 1);
    expect(result.current.js?.worst).toBeCloseTo(RATE, 1);
  });

  it('forgets everything when it starts over', async () => {
    const { result } = await renderHookWithProviders(() => useFrameRate());
    await wait(1100);

    await act(() => {
      result.current.startOver();
      return Promise.resolve();
    });

    expect(result.current.ui).toBeNull();
    expect(result.current.js).toBeNull();

    await wait(1100);

    expect(result.current.ui?.now).toBeCloseTo(RATE, 1);
    expect(result.current.js?.now).toBeCloseTo(RATE, 1);
  });

  it('stops measuring when it leaves the screen', async () => {
    const { unmount } = await renderHookWithProviders(() => useFrameRate());
    await wait(100);

    await unmount();
    requestFrame.mockClear();
    await wait(1100);

    expect(requestFrame).not.toHaveBeenCalled();
  });
});
