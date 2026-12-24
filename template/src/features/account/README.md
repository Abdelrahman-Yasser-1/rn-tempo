# Account

## Purpose

Lets the signed-in person change the password and delete the account.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `ChangePasswordScreen`: Form with the current password and a new one, typed twice.
- `DeleteAccountScreen`: Asks for the password and for a confirmation, then deletes the account and signs out.

## Screens and routes

Routes of the Settings stack (`SettingsStackParamList`): `ChangePassword` and `DeleteAccount`. Settings has a row for each.

## Data

`api/account.api.ts` sends `POST /auth/change-password` and `POST /auth/delete-account`, validated by `api/schemas.ts`. `useChangePasswordMutation` stores the new tokens; `useDeleteAccountMutation` signs out.

## Spec

[`specs/account/spec.md`](../../../specs/account/spec.md), with its [design](../../../specs/account/design.md) and [tasks](../../../specs/account/tasks.md).
