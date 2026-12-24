import { screen } from '@testing-library/react';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { addAdmin, codeFor, PASSWORD } from '../../../../api/test/portal.ts';
import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';

let backend: Backend;

beforeAll(async () => {
  backend = await startBackend();
});

afterAll(() => backend.stop());

async function fill(user: ReturnType<typeof open>['user'], fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) {
    await user.clear(screen.getByLabelText(label));
    await user.type(screen.getByLabelText(label), value);
  }
}

it('AC-B-6: signs in with email, password and code, and out again', async () => {
  backend.signOut();
  const person = await addAdmin(backend.api, 'editor');
  const { user } = open('/');
  await heading('Sign in to the portal');

  await fill(user, { Email: person.email, Password: PASSWORD, Code: '000000' });
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('This did not work');
  // The code is used up. The rest stays, so that nobody types it twice.
  expect(screen.getByLabelText('Code')).toHaveValue('');
  expect(screen.getByLabelText('Code')).toHaveFocus();
  expect(screen.getByLabelText('Email')).toHaveValue(person.email);

  await fill(user, { Code: codeFor(backend.api, person.key) });
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  await heading('There is nothing here for your role yet');
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  await heading('Sign in to the portal');
});

it('AC-B-6: an invited person scans the code, creates the account and can sign in', async () => {
  await backend.enter('owner');
  await fetch('/api/v1/admin/invites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'mona@team.example.com', role: 'viewer' }),
  });
  backend.signOut();
  const link = /\/invite#\S+/.exec(backend.api.mails.at(-1)?.text ?? '')?.[0] ?? '';

  const { user } = open(link);
  await heading('Join the portal');
  expect(await screen.findByText(/as Viewer with the address mona@team/)).toBeVisible();
  expect(screen.getByRole('img', { name: 'QR code for the authenticator app' })).toBeVisible();
  const key = screen.getByText(/^[A-Z2-7]{4}( [A-Z2-7]{1,4})+$/).textContent.replaceAll(' ', '');

  const account = { 'Your name': 'Mona', 'New password': 'four words are fine' };
  await fill(user, { ...account, 'Code from the app': '000000' });
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByText(/This code is not right/)).toBeVisible();

  await fill(user, { 'Code from the app': codeFor(backend.api, key) });
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  await heading('Your account is ready');
  await user.click(screen.getByRole('link', { name: 'Go to sign-in' }));
  await heading('Sign in to the portal');
});

it('says that an old invite does not work, instead of showing a form', async () => {
  open('/invite#this-token-does-not-exist-anywhere');
  await heading('This invite does not work any more');
  expect(screen.queryByRole('button')).toBeNull();
});
