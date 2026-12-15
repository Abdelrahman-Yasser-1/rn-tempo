import type { NetworkInterfaceInfo } from 'node:os';
import { expect, it } from 'vitest';
import { missingCertificateAddresses } from '../src/shared/certs.ts';

it('AC-M12: finds every current external IPv4 absent from certificate SANs on each check', () => {
  const info = (address: string, internal = false, family: 'IPv4' | 'IPv6' = 'IPv4'): NetworkInterfaceInfo => ({ address, internal, family, netmask: '255.255.255.0', mac: '00:00:00:00:00:00', cidr: `${address}/24`, ...(family === 'IPv6' ? { scopeid: 0 } : {}) } as NetworkInterfaceInfo);
  const interfaces = { en0: [info('192.168.1.2')], en1: [info('10.1.1.2')], lo0: [info('127.0.0.1', true), info('::1', true, 'IPv6')] };
  const cert = { checkIP: (address: string) => address === '192.168.1.2' ? address : undefined };
  expect(missingCertificateAddresses(cert, interfaces)).toEqual(['10.1.1.2']);
  interfaces.en0 = [info('192.168.2.2')];
  expect(missingCertificateAddresses(cert, interfaces)).toEqual(['192.168.2.2', '10.1.1.2']);
  expect(missingCertificateAddresses(undefined, interfaces)).toEqual(['192.168.2.2', '10.1.1.2']);
});
