import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { ScreenFooter } from './ScreenFooter';

const layout = (height: number) => ({ nativeEvent: { layout: { height } } });

describe('ScreenFooter', () => {
  it('AC-8: lifts the main button above the keyboard and leaves the rest behind it', async () => {
    const onSizeChange = jest.fn();
    await renderWithProviders(
      <ScreenFooter
        more={<Text>Create account</Text>}
        padding="xl"
        insetBottom={34}
        size={{ main: 76, below: 98 }}
        onSizeChange={onSizeChange}
        testID="footer"
      >
        <Text>Sign in</Text>
      </ScreenFooter>,
    );
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the footer itself has no role
    expect(screen.getByTestId('footer')).toHaveProp('offset', { opened: 98 });

    await fireEvent(screen.getByText('Sign in'), 'layout', layout(76));
    await fireEvent(screen.getByText('Create account'), 'layout', layout(98));
    expect(onSizeChange.mock.calls).toEqual([[{ main: 76 }], [{ below: 98 }]]);
  });
});
