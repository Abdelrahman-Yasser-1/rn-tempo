import { OnlyOnPhone } from './OnlyOnPhone';

export default function DateTimePicker() {
  return <OnlyOnPhone name="Date and time wheel" />;
}

export const DateTimePickerAndroid = {
  open: () => {},
  dismiss: () => Promise.resolve(true),
};
