import { describe, expect, it } from 'vitest';

import { changedSettings, cleanSettings, proxyProblem, timeoutProblem } from './SettingsSection';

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

  it('keeps a proxy and checks how it is written', () => {
    expect(cleanSettings({ proxy: '  ' })).toBe(undefined);
    expect(cleanSettings({ proxy: 'http://proxy.local:8080' })).toEqual({
      proxy: 'http://proxy.local:8080',
    });
    expect(changedSettings({ proxy: 'http://proxy.local:8080', cookies: false })).toBe(2);
    expect(proxyProblem('')).toBeNull();
    expect(proxyProblem('http://ann:pw@proxy.local:8080')).toBeNull();
    expect(proxyProblem('http://{{proxyHost}}:8080')).toBeNull();
    expect(proxyProblem('proxy.local')).toBe('Write the proxy like http://proxy.local:8080.');
    expect(proxyProblem('socks5://proxy.local:1080')).toBe(
      'Only an http:// proxy works; https and SOCKS proxies don’t.',
    );
    expect(proxyProblem('http://proxy.local:8080/path')).toBe(
      'Give only the host and port, like http://proxy.local:8080.',
    );
  });
});
