import { fireEvent, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { PressSurface } from './PressSurface';

const TOUCH = { nativeEvent: { pageX: 0, pageY: 0 } };

const surface = () => screen.getByRole('button', { name: 'Open' });
const shape = () => surface().children[0] as TestInstance;

const setup = (props: Partial<React.ComponentProps<typeof PressSurface>> = {}) =>
  renderWithProviders(
    <PressSurface accessibilityRole="button" accessibilityLabel="Open" {...props}>
      <Text>Content</Text>
    </PressSurface>,
  );

afterEach(() => {
  jest.restoreAllMocks();
});

describe('PressSurface', () => {
  it('AC-4: gets smaller on an iPhone, and has no ripple', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const { rerender } = await setup();
    await fireEvent(surface(), 'pressIn', TOUCH);
    await rerender(
      <PressSurface accessibilityRole="button" accessibilityLabel="Open">
        <Text>Content</Text>
      </PressSurface>,
    );
    expect(shape()).toHaveStyle({ transform: [{ scale: 0.97 }] });
    expect(shape().children).toHaveLength(1);
  });

  it('AC-4: has a ripple below its content on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await setup();
    expect((shape().children as TestInstance[]).map((child) => child.type)).toEqual([
      'View',
      'Text',
    ]);
  });

  it('gives the shape to the part that moves, and passes the handlers on', async () => {
    const onPress = jest.fn();
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    const { user } = await setup({ style: { padding: 4 }, onPress, onPressIn, onPressOut });
    expect(shape()).toHaveStyle({ padding: 4 });
    await user.press(surface());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPressOut).toHaveBeenCalledTimes(1);
  });
});
