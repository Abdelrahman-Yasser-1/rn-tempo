import { describe, expect, it } from 'vitest';

import type { AuditEntry } from '../api/team';

import { auditCsv } from './auditCsv';

const entry = (over: Partial<AuditEntry> = {}): AuditEntry => ({ id: 1, at: '2026-12-13T10:00:00Z', actor: { kind: 'account', id: '2', label: 'ed@example.com' }, backend: 'shop', action: 'PATCH /data/:collection/:id', target: 'products/1', status: 200, denied: false, summary: null, ...over });

describe('audit log as CSV (T17.D4, S7)', () => {
  it('AC-D4-62: writes one row per entry with the kind of actor and the result, quoting commas and quotes', () => {
    expect(auditCsv([entry(), entry({ id: 2, actor: { kind: 'key', id: '7', label: 'ci-bot' }, target: 'a "big", lamp', status: 403, denied: true })])).toBe(
      'time,who,kind,action,target,result\n' +
        '2026-12-13T10:00:00Z,ed@example.com,person,PATCH /data/:collection/:id,products/1,200\n' +
        '2026-12-13T10:00:00Z,ci-bot,API key,PATCH /data/:collection/:id,"a ""big"", lamp",Refused (403)\n',
    );
  });
});
