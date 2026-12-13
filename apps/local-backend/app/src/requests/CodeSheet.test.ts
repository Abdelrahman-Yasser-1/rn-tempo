import { describe, expect, it } from 'vitest';

import type { RunnerEnvironment } from '../api/admin-api.gen';

import { fillText, fillVariables, loadCodeTarget } from './CodeSheet';

const staging: RunnerEnvironment = {
  name: 'Staging',
  variables: [
    { name: 'baseUrl', value: 'https://staging.example.com' },
    { name: 'user', value: 'ada' },
    { name: 'token', secret: true, hasValue: true },
  ],
};

describe('fillVariables', () => {
  it('fills in plain values and keeps secrets and missing variables as written', () => {
    expect(fillText('{{baseUrl}}/v1?t={{token}}&x={{nope}}', staging)).toBe(
      'https://staging.example.com/v1?t={{token}}&x={{nope}}',
    );
  });

  it('keeps dynamic variables as written, since each send gets a new value', () => {
    expect(fillText('{{baseUrl}}/{{$uuid}}', staging)).toBe(
      'https://staging.example.com/{{$uuid}}',
    );
  });

  it('fills the URL, headers and every kind of body', () => {
    const request = {
      method: 'POST',
      url: '{{baseUrl}}/login',
      headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }],
    };
    expect(
      fillVariables({ ...request, body: { kind: 'json', text: '{"u":"{{user}}"}' } }, staging),
    ).toEqual({
      method: 'POST',
      url: 'https://staging.example.com/login',
      headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }],
      body: { kind: 'json', text: '{"u":"ada"}' },
    });
    expect(
      fillVariables(
        {
          ...request,
          body: {
            kind: 'form',
            fields: [
              { name: 'u', value: '{{user}}' },
              { name: 'f', file: 'a.png' },
            ],
          },
        },
        staging,
      ).body,
    ).toEqual({
      kind: 'form',
      fields: [
        { name: 'u', value: 'ada' },
        { name: 'f', file: 'a.png' },
      ],
    });
    expect(
      fillVariables(
        {
          ...request,
          body: {
            kind: 'graphql',
            query: 'query { u(id: "{{user}}") }',
            variables: '{"t":"{{token}}"}',
          },
        },
        staging,
      ).body,
    ).toEqual({
      kind: 'graphql',
      query: 'query { u(id: "ada") }',
      variables: '{"t":"{{token}}"}',
    });
  });

  it('leaves the request alone with no environment', () => {
    expect(fillText('{{baseUrl}}/v1', undefined)).toBe('{{baseUrl}}/v1');
  });
});

describe('loadCodeTarget', () => {
  it('starts on cURL and ignores a language it does not know', () => {
    window.localStorage.clear();
    expect(loadCodeTarget()).toBe('curl');
    window.localStorage.setItem('mockyard.requests.codeTarget.v1', 'cobol');
    expect(loadCodeTarget()).toBe('curl');
    window.localStorage.setItem('mockyard.requests.codeTarget.v1', 'swift');
    expect(loadCodeTarget()).toBe('swift');
  });
});
