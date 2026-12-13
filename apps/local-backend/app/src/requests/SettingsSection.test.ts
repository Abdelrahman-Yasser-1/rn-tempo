import { describe, expect, it } from 'vitest';

import { changedSettings, cleanSettings, timeoutProblem } from './SettingsSection';

describe('request settings', () => {
  it('leaves the defaults out', () => {
    expect(cleanSettings({ followRedirects: true, insecureTls: false, timeoutMs: 30000 })).toBe(
      undefined,
    );
    expect(cleanSettings({ followRedirects: false, timeoutMs: 5000 })).toEqual({
      followRedirects: false,
      timeoutMs: 5000,
    });
    expect(changedSettings({ insecureTls: true })).toBe(1);
    expect(cleanSettings({ cookies: true })).toBe(undefined);
    expect(cleanSettings({ cookies: false })).toEqual({ cookies: false });
    expect(changedSettings(undefined)).toBe(0);
  });

  it('checks the timeout in seconds', () => {
    expect(timeoutProblem('')).toBeNull();
    expect(timeoutProblem('2.5')).toBeNull();
    expect(timeoutProblem('0')).toBe('Give a number of seconds above 0.');
    expect(timeoutProblem('soon')).toBe('Give a number of seconds above 0.');
    expect(timeoutProblem('301')).toBe('The engine waits at most 300 seconds.');
  });
});
