import { waitFor } from '@testing-library/react-native';

import { appIconService } from '@services/app-icon';
import { toast } from '@services/toast/toast';
import { actAsync } from '@test-utils/act';
import { renderHookWithProviders } from '@test-utils/renderWithProviders';

import { useAppIconScreen } from './useAppIconScreen';

afterEach(() => {
  jest.restoreAllMocks();
});

it('AC-I-1: ignores repeated and unknown selections and reports a failed switch', async () => {
  jest.spyOn(appIconService, 'getIcon').mockResolvedValue('amber');
  const write = jest.spyOn(appIconService, 'setIcon').mockRejectedValue(new Error('change failed'));
  const error = jest.spyOn(toast, 'error').mockImplementation(jest.fn());
  const { result } = await renderHookWithProviders(useAppIconScreen);
  await waitFor(() => {
    expect(result.current.value).toBe('amber');
  });
  await actAsync(() => {
    result.current.onChange('amber');
    result.current.onChange('unknown');
    result.current.onChange('sapphire');
    result.current.onChange('orchid');
  });
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith('sapphire');
  expect(error).toHaveBeenCalledWith('Couldn’t change the app icon.');
  expect(result.current.disabled).toBe(false);
  expect(result.current.value).toBe('amber');
});
