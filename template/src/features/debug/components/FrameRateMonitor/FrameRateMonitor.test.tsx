import { act, screen } from '@testing-library/react-native';

import { useFrameRate } from '@features/debug/hooks/useFrameRate';
import { useFrameRateStore } from '@features/debug/store/frameRate.store';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { FrameRateMonitor } from './FrameRateMonitor';

jest.mock('@features/debug/hooks/useFrameRate');

const startOver = jest.fn();

function measure(readings: Partial<ReturnType<typeof useFrameRate>>) {
  jest.mocked(useFrameRate).mockReturnValue({ ui: null, js: null, startOver, ...readings });
}

beforeEach(() => {
  startOver.mockClear();
  measure({});
});

afterEach(async () => {
  await act(() => {
    useFrameRateStore.setState({ isShown: false });
    return Promise.resolve();
  });
});

describe('FrameRateMonitor', () => {
  it('AC-M-4: shows and measures nothing until it is switched on', async () => {
    await renderWithProviders(<FrameRateMonitor />);

    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
    expect(useFrameRate).not.toHaveBeenCalled();
  });

  it('AC-M-4: shows both threads: now, on average and in the worst second', async () => {
    useFrameRateStore.setState({ isShown: true });
    measure({
      ui: { now: 60.2, average: 59.7, worst: 57.9 },
      js: { now: 41.3, average: 55.2, worst: 12.4 },
    });

    await renderWithProviders(<FrameRateMonitor />);

    expect(screen.getByText('UI 60 · avg 60 · low 58')).toBeOnTheScreen();
    expect(screen.getByText('JS 41 · avg 55 · low 12')).toBeOnTheScreen();
  });

  it('says that it is still measuring in the first second', async () => {
    useFrameRateStore.setState({ isShown: true });

    await renderWithProviders(<FrameRateMonitor />);

    expect(screen.getByText('UI …')).toBeOnTheScreen();
    expect(screen.getByText('JS …')).toBeOnTheScreen();
  });

  it('starts again when somebody taps the numbers', async () => {
    useFrameRateStore.setState({ isShown: true });
    const { user } = await renderWithProviders(<FrameRateMonitor />);

    await user.press(screen.getByRole('button', { name: /^UI …/ }));

    expect(startOver).toHaveBeenCalledTimes(1);
  });
});
