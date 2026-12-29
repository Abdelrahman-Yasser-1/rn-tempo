import { appIconService } from './index';
import NativeAppIcon, { type Spec } from './NativeAppIcon';

if (!NativeAppIcon) {
  throw new Error('Expected native app icon Jest mock');
}
const native = jest.mocked(NativeAppIcon);

it.each([
  ['default', null],
  ['sapphire', 'Sapphire'],
  ['amber', 'Amber'],
  ['orchid', 'Orchid'],
] as const)('AC-I-1: switches and reads the %s icon', async (name, nativeName) => {
  expect(appIconService.isSupported()).toBe(true);
  await appIconService.setIcon(name);
  expect(native.setIcon.mock.lastCall).toEqual([nativeName]);
  native.getIcon.mockResolvedValueOnce(nativeName);
  await expect(appIconService.getIcon()).resolves.toBe(name);
});

it('AC-12: takes an icon of an older version for the default', async () => {
  native.getIcon.mockResolvedValueOnce('Ocean');
  await expect(appIconService.getIcon()).resolves.toBe('default');
});

it('AC-I-4: reports an unsupported platform without calling the switch', async () => {
  native.isSupported.mockReturnValue(false);
  native.setIcon.mockClear();
  try {
    expect(appIconService.isSupported()).toBe(false);
    await expect(appIconService.getIcon()).resolves.toBe('default');
    await expect(appIconService.setIcon('sapphire')).rejects.toThrow('unsupported');
    expect(native.setIcon.mock.calls).toHaveLength(0);
  } finally {
    native.isSupported.mockReturnValue(true);
  }
});

it('AC-I-4: loads when the native module is absent', async () => {
  const binding = jest.requireMock<{ default: Spec | null }>('./NativeAppIcon');
  const replacement = jest.replaceProperty(binding, 'default', null);
  try {
    expect(appIconService.isSupported()).toBe(false);
    await expect(appIconService.getIcon()).resolves.toBe('default');
    await expect(appIconService.setIcon('amber')).rejects.toThrow('unsupported');
  } finally {
    replacement.restore();
  }
});

it('AC-I-1: propagates native switch errors', async () => {
  const failure = new Error('Icon change failed');
  native.setIcon.mockRejectedValueOnce(failure);
  await expect(appIconService.setIcon('orchid')).rejects.toBe(failure);
});

it('AC-I-1: accepts a switch that iOS made and then reported as failed', async () => {
  native.setIcon.mockRejectedValueOnce(new Error('Resource temporarily unavailable'));
  native.getIcon.mockResolvedValueOnce('Amber');
  await expect(appIconService.setIcon('amber')).resolves.toBeUndefined();
});
