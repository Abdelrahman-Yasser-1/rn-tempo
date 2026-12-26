import Toast from 'react-native-toast-message';

import { toast } from './toast';

describe('toast', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps the generic show call onto the library with a 4 second default duration', () => {
    const show = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
    toast.show({ title: 'Saved' });
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'info',
        text1: 'Saved',
        text2: undefined,
        visibilityTime: 4000,
      }),
    );
  });

  it('passes an explicit type, message, duration and press handler through', () => {
    const show = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
    const onPress = jest.fn();
    toast.show({
      type: 'warning',
      title: 'Low battery',
      description: 'Connect a charger',
      durationMs: 1500,
      onPress,
    });
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'warning',
        text1: 'Low battery',
        text2: 'Connect a charger',
        visibilityTime: 1500,
        onPress,
      }),
    );
  });

  it.each([
    ['success', toast.success],
    ['error', toast.error],
    ['info', toast.info],
    ['warning', toast.warning],
  ] as const)('the %s shortcut shows a %s toast', (type, shortcut) => {
    const show = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
    shortcut('Title', 'Body');
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ type, text1: 'Title', text2: 'Body' }),
    );
  });

  it('hide dismisses the visible toast', () => {
    const hide = jest.spyOn(Toast, 'hide').mockReturnValue(undefined);
    toast.hide();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('maps actions and the close button into the library props', () => {
    const show = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
    const actions = [{ label: 'Undo', onPress: jest.fn() }];
    toast.show({ title: 'Deleted', actions, isClosable: true });
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ props: { actions, isClosable: true } }),
    );
  });

  it('hides itself by default and stays on screen when fixed', () => {
    const show = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
    toast.show({ title: 'Auto' });
    toast.show({ title: 'Sticky', isFixed: true, durationMs: 100 });
    expect(show).toHaveBeenNthCalledWith(1, expect.objectContaining({ autoHide: true }));
    expect(show).toHaveBeenNthCalledWith(2, expect.objectContaining({ autoHide: false }));
  });

  describe('onHide', () => {
    /** What the library does when the toast on the screen goes away. */
    const hideLast = (show: jest.SpyInstance) => {
      (show.mock.lastCall as [{ onHide: () => void }])[0].onHide();
    };

    it('is called once when the toast goes away', () => {
      const show = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
      const onHide = jest.fn();
      toast.show({ title: 'Removed', onHide });
      expect(onHide).not.toHaveBeenCalled();
      hideLast(show);
      hideLast(show);
      expect(onHide).toHaveBeenCalledTimes(1);
    });

    it('is called when another toast takes the place, which the library does not tell', () => {
      const show = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
      const onHide = jest.fn();
      toast.show({ title: 'Removed', onHide });
      toast.show({ title: 'Saved' });
      expect(onHide).toHaveBeenCalledTimes(1);
      hideLast(show);
      expect(onHide).toHaveBeenCalledTimes(1);
    });
  });
});
