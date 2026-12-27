import { useNavigation } from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse, passthrough } from 'msw';

import { ENV } from '@config/env';
import { useCurrentUser } from '@features/auth';
import type { SettingsStackParamList } from '@navigation/types';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { toast } from '@services/toast/toast';
import { Button } from '@shared/components';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { MOCK_ACCESS_TOKEN, MOCK_REFRESH_TOKEN } from '@test-utils/seed';

import { ContactScreen } from './ContactScreen';

// A real stack, because leaving is what half of these tests are about.
const Stack = createNativeStackNavigator<Pick<SettingsStackParamList, 'Settings' | 'Contact'>>();

function PreviousScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<SettingsStackParamList>>();
  const email = useCurrentUser()?.email;
  return (
    <Button
      title={`Open for ${email ?? 'nobody'}`}
      onPress={() => {
        navigation.navigate('Contact');
      }}
    />
  );
}

const SEND_URL = `${ENV.API_BASE_URL}/support/messages`;
/** The bodies of the messages that were sent. */
const sent: unknown[] = [];
let toastSpy: jest.SpyInstance;

beforeEach(async () => {
  sent.length = 0;
  toastSpy = jest.spyOn(toast, 'show').mockReturnValue(undefined);
  await tokenStore.setTokens({
    accessToken: MOCK_ACCESS_TOKEN,
    refreshToken: MOCK_REFRESH_TOKEN,
  });
  server.use(
    http.post(SEND_URL, async ({ request }) => {
      sent.push(await request.clone().json());
      return passthrough();
    }),
  );
});

afterEach(async () => {
  toastSpy.mockRestore();
  await act(() => {
    onlineManager.setOnline(true);
  });
});

async function openForm() {
  const view = await renderWithProviders(
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Settings" component={PreviousScreen} />
      <Stack.Screen name="Contact" component={ContactScreen} />
    </Stack.Navigator>,
    { authenticated: true },
  );
  await view.user.press(screen.getByRole('button', { name: /^Open for/ }));
  return view;
}

const field = () => screen.getByLabelText('Your message');
const write = (text: string) => fireEvent.changeText(field(), text);
type View = Awaited<ReturnType<typeof openForm>>;
const pressSend = ({ user }: View) =>
  user.press(screen.getByRole('button', { name: 'Send message' }));
const goBack = ({ user }: View) => user.press(screen.getByRole('button', { name: 'Back' }));

async function sendMessage() {
  const view = await openForm();
  await view.user.press(screen.getByRole('radio', { name: 'An idea' }));
  await write('  A dark icon, please.  ');
  await pressSend(view);
  return view;
}

const isClosed = () => screen.queryByLabelText('Your message') === null;

describe('ContactScreen', () => {
  test('AC-6: says who reads the message and where the answer goes', async () => {
    await openForm();

    expect(
      screen.getByText(
        /Our support team reads your message and answers by email to \u2066[^@]+@[^@]+\u2069/,
      ),
    ).toBeOnTheScreen();
    for (const name of ['My account', "Something doesn't work", 'An idea', 'Something else']) {
      expect(screen.getByRole('radio', { name })).not.toBeChecked();
    }
  });

  test('AC-6: asks for a topic and a message before it sends', async () => {
    const view = await openForm();
    await write('   ');
    await pressSend(view);

    expect(await screen.findByText('Choose a topic.')).toBeOnTheScreen();
    expect(screen.getByText('Write a message.')).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  test('AC-6: takes 2000 characters and shows the counter near the limit', async () => {
    await openForm();
    expect(field()).toHaveProp('maxLength', 2000);

    await write('x'.repeat(1799));
    expect(screen.queryByText('1799/2000')).toBeNull();
    await write('x'.repeat(1800));
    expect(screen.getByText('1800/2000')).toBeOnTheScreen();
  });

  test('AC-7: sends the message, says so and goes back without a question', async () => {
    await sendMessage();

    await waitFor(() => {
      expect(isClosed()).toBe(true);
    });
    expect(sent).toEqual([{ topic: 'idea', message: 'A dark icon, please.' }]);
    expect(toastSpy).toHaveBeenCalledWith({
      type: 'success',
      title: "Message sent. We'll answer by email.",
    });
  });

  test('AC-7: keeps the text when sending fails, and can send it again', async () => {
    server.use(http.post(SEND_URL, () => HttpResponse.json({}, { status: 500 }), { once: true }));
    const view = await sendMessage();

    expect(await screen.findByText(/Something went wrong on our side/)).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue('  A dark icon, please.  ');
    expect(toastSpy).not.toHaveBeenCalled();

    await pressSend(view);
    await waitFor(() => {
      expect(isClosed()).toBe(true);
    });
  });

  test('AC-7: fails at once without a connection, and does not send later', async () => {
    onlineManager.setOnline(false);
    server.use(http.post(SEND_URL, () => HttpResponse.error()));
    await sendMessage();

    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue('  A dark icon, please.  ');
  });

  describe('AC-8: says when to try again after too many messages', () => {
    test.each([
      ['3541', 'You have sent many messages. Try again in 60 minutes.'],
      ['30', 'You have sent many messages. Try again in 1 minute.'],
      [undefined, 'You have sent many messages. Try again later.'],
    ])('with Retry-After %s', async (seconds, message) => {
      server.use(
        http.post(SEND_URL, () =>
          HttpResponse.json(
            {},
            { status: 429, headers: seconds === undefined ? {} : { 'Retry-After': seconds } },
          ),
        ),
      );
      await sendMessage();

      expect(await screen.findByText(message)).toBeOnTheScreen();
      expect(field()).toHaveDisplayValue('  A dark icon, please.  ');
    });
  });

  test('AC-9: asks before a text is lost, and stays or leaves', async () => {
    const view = await openForm();
    await write('Half a message');
    await goBack(view);

    expect(await screen.findByText('Leave without sending?')).toBeOnTheScreen();
    await view.user.press(screen.getByRole('button', { name: 'Keep writing' }));
    expect(field()).toHaveDisplayValue('Half a message');

    await goBack(view);
    await view.user.press(await screen.findByRole('button', { name: 'Leave' }));
    await waitFor(() => {
      expect(isClosed()).toBe(true);
    });
    expect(sent).toEqual([]);
  });

  test('AC-9: leaves an empty form without a question', async () => {
    const view = await openForm();
    await view.user.press(screen.getByRole('radio', { name: 'An idea' }));
    await write('  ');
    await goBack(view);

    await waitFor(() => {
      expect(isClosed()).toBe(true);
    });
  });
});
