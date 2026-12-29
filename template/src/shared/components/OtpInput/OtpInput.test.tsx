import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { renderWithProviders } from '@test-utils/renderWithProviders';

import { OtpInput } from './OtpInput';
import type { OtpInputProps } from './types';

const box = (index: number) =>
  // eslint-disable-next-line rn-tempo/discouraged-syntax -- The boxes are hidden from a screen reader, so a role cannot find them.
  screen.getByTestId(`code.box-${String(index)}`, { includeHiddenElements: true });

const field = () => screen.getByLabelText('Code with 6 digits');

function Code({ onComplete }: Readonly<Pick<OtpInputProps, 'onComplete'>>) {
  const [value, setValue] = useState('');
  return <OtpInput value={value} onChangeText={setValue} onComplete={onComplete} testID="code" />;
}

describe('OtpInput', () => {
  it('is one field for a screen reader, whatever its length', async () => {
    await renderWithProviders(<OtpInput value="12" length={4} onChangeText={jest.fn()} />);
    expect(screen.getByLabelText('Code with 4 digits')).toHaveDisplayValue('12');
    expect(screen.queryByText('1')).not.toBeOnTheScreen();
  });

  // It opens together with the screen, before iOS knows the colours of the app.
  it('AC-14: asks for a keyboard in the colours of the theme', async () => {
    await renderWithProviders(<OtpInput value="" onChangeText={jest.fn()} testID="code" />);
    expect(field()).toHaveProp('keyboardAppearance', 'light');
  });

  it('draws one box for each digit', async () => {
    await renderWithProviders(<OtpInput value="12" onChangeText={jest.fn()} testID="code" />);
    expect(box(0)).toHaveTextContent('1');
    expect(box(1)).toHaveTextContent('2');
    expect(box(5)).toHaveTextContent('');
  });

  it('keeps every digit when they arrive faster than the screen draws', async () => {
    const onComplete = jest.fn();
    const { user } = await renderWithProviders(<Code onComplete={onComplete} />);
    await user.type(field(), '123456');
    expect(field()).toHaveDisplayValue('123456');
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith('123456');
  });

  it('takes the digits out of a pasted text', async () => {
    const onChangeText = jest.fn();
    const onComplete = jest.fn();
    await renderWithProviders(
      <OtpInput value="" onChangeText={onChangeText} onComplete={onComplete} />,
    );
    await fireEvent.changeText(field(), 'Code: 123 456 789');
    expect(onChangeText).toHaveBeenLastCalledWith('123456');
    expect(onComplete).toHaveBeenCalledWith('123456');
  });

  it('does not complete twice when somebody types on after the last digit', async () => {
    const onChangeText = jest.fn();
    const onComplete = jest.fn();
    await renderWithProviders(
      <OtpInput value="123456" onChangeText={onChangeText} onComplete={onComplete} />,
    );
    await fireEvent.changeText(field(), '1234567');
    expect(onChangeText).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('takes the last digit away on backspace', async () => {
    const onChangeText = jest.fn();
    await renderWithProviders(<OtpInput value="123" onChangeText={onChangeText} />);
    await fireEvent.changeText(field(), '12');
    expect(onChangeText).toHaveBeenLastCalledWith('12');
  });

  it('announces the error text and can be disabled', async () => {
    await renderWithProviders(
      <OtpInput value="" errorText="Enter the 6-digit code." disabled onChangeText={jest.fn()} />,
    );
    expect(screen.getByRole('alert', { name: 'Enter the 6-digit code.' })).toBeOnTheScreen();
    expect(field()).toHaveProp('editable', false);
  });

  it('hides the text of the field with a colour that Android does not take for none', async () => {
    await renderWithProviders(<OtpInput value="48" onChangeText={jest.fn()} />);
    // `transparent` is 0, which is also how React Native stores a missing colour there.
    expect(screen.getByLabelText(/code/i)).toHaveStyle({ color: 'rgba(0, 0, 0, 0.01)' });
  });
});
