import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { authKeys, useAuthStore } from '@features/auth';
import { pickImage } from '@services/files/files';
import { toast } from '@services/toast/toast';
import { createUser } from '@test-utils/factories/user';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { ProfilePhoto } from './ProfilePhoto';

jest.mock('@services/files/files');

const PHOTO = 'https://api.example.test/api/v1/photos/new.jpg';
const PICKED = {
  uri: 'file:///me.jpg',
  name: 'me.jpg',
  type: 'image/jpeg',
  size: 3,
  base64: 'aGk=',
};
const WITHOUT = createUser({ firstName: 'Ada', lastName: 'Lovelace', image: '' });

/** Answers `PUT /auth/me/photo` like the server, and records what the app sent. */
function recordPhotos() {
  const bodies: unknown[] = [];
  server.use(
    http.put('*/auth/me/photo', async ({ request }) => {
      const body = (await request.json()) as { data: string | null };
      bodies.push(body);
      return HttpResponse.json({ ...WITHOUT, image: body.data === null ? '' : PHOTO });
    }),
  );
  return bodies;
}

async function renderPhoto(image = '') {
  useAuthStore.setState({ status: 'signedIn', user: { ...WITHOUT, image } });
  return renderWithProviders(<ProfilePhoto />);
}

beforeEach(() => {
  jest.spyOn(toast, 'show').mockImplementation(jest.fn());
  jest.spyOn(BottomSheetModal.prototype, 'dismiss').mockImplementation(function dismiss(this: {
    props: { onDismiss?: () => void };
  }) {
    this.props.onDismiss?.();
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('ProfilePhoto', () => {
  test('AC-5: a chosen photo is sent and shown everywhere', async () => {
    const bodies = recordPhotos();
    jest.mocked(pickImage).mockResolvedValue([PICKED]);
    const { user, queryClient } = await renderPhoto();

    await user.press(screen.getByRole('button', { name: 'Add a photo' }));
    await user.press(screen.getByText('Choose from photos'));

    expect(await screen.findByRole('button', { name: 'Change photo' })).toBeOnTheScreen();
    expect(bodies).toEqual([{ data: 'aGk=' }]);
    expect(useAuthStore.getState().user).toMatchObject({ image: PHOTO });
    expect(queryClient.getQueryData(authKeys.me())).toMatchObject({ image: PHOTO });
  });

  test('AC-6: a photo can be removed, and there is nothing to remove without one', async () => {
    const bodies = recordPhotos();
    const { user } = await renderPhoto(PHOTO);

    await user.press(screen.getByRole('button', { name: 'Remove photo' }));

    expect(await screen.findByRole('button', { name: 'Add a photo' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove photo' })).not.toBeOnTheScreen();
    expect(bodies).toEqual([{ data: null }]);
  });

  test('AC-7: the old photo stays and a message shows when the server refuses', async () => {
    server.use(
      http.put('*/auth/me/photo', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    );
    const { user } = await renderPhoto(PHOTO);

    await user.press(screen.getByRole('button', { name: 'Remove photo' }));

    await waitFor(() => {
      expect(toast.show).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    });
    expect(useAuthStore.getState().user).toMatchObject({ image: PHOTO });
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeEnabled();
  });

  test('sends nothing when the phone gives no bytes', async () => {
    const bodies = recordPhotos();
    jest.mocked(pickImage).mockResolvedValue([{ ...PICKED, base64: undefined }]);
    const { user } = await renderPhoto();

    await user.press(screen.getByRole('button', { name: 'Add a photo' }));
    await user.press(screen.getByText('Choose from photos'));

    await waitFor(() => {
      expect(toast.show).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Could not get the file. Try again.' }),
      );
    });
    expect(bodies).toEqual([]);
  });
});

test('AC-3: a photo reply after sign-out cannot put the user back', async () => {
  const { user, queryClient } = await renderPhoto(PHOTO);
  server.use(
    http.put('*/auth/me/photo', async () => {
      await useAuthStore.getState().signOut();
      return HttpResponse.json(WITHOUT);
    }),
  );
  await user.press(screen.getByRole('button', { name: 'Remove photo' }));
  await waitFor(() => {
    expect(useAuthStore.getState().status).toBe('signedOut');
  });
  await waitFor(() => {
    expect(queryClient.isMutating()).toBe(0);
  });
  expect(useAuthStore.getState().user).toBeNull();
  expect(queryClient.getQueryData(authKeys.me())).toBeUndefined();
});
