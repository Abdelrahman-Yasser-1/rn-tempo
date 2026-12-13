import { describe, expect, it } from 'vitest';

import type { CollectionDef, Definition, EndpointDef } from '../api/types';
import { draftOf, fieldFrom, fieldTypeText, hiddenForRead, hiddenOf, tableAccess, withFieldMoved, withHidden } from './fields';

const orders: CollectionDef = {
  name: 'orders',
  fields: [
    { name: 'userId', type: 'relation', relationTo: 'users', required: true },
    { name: 'total', type: 'number', required: true },
    { name: 'status', type: 'enum', enumValues: ['new', 'paid', 'sent', 'done'] },
    { name: 'note', type: 'string', unique: true },
  ],
};
const crud = (id: string, action: 'list' | 'get' | 'create' | 'update' | 'delete', extra: Partial<Extract<EndpointDef, { type: 'crud' }>> = {}): EndpointDef => ({
  id,
  method: action === 'create' ? 'POST' : action === 'update' ? 'PATCH' : action === 'delete' ? 'DELETE' : 'GET',
  path: action === 'list' || action === 'create' ? '/v1/orders' : '/v1/orders/:id',
  type: 'crud',
  collection: 'orders',
  action,
  ...extra,
});
const definition: Definition = {
  name: 'shop',
  collections: [orders, { name: 'users', fields: [] }],
  endpoints: [
    crud('list', 'list'),
    crud('mine', 'get', { auth: 'bearer', ownerField: 'userId', hiddenFields: ['note'] }),
    crud('add', 'create', { auth: 'bearer', ownerField: 'userId' }),
    crud('edit', 'update', { auth: 'bearer', hiddenFields: ['note'] }),
    { id: 'other', method: 'GET', path: '/v1/users', type: 'crud', collection: 'users', action: 'list' },
  ],
};

describe('Fields helpers (T17.D2, design D4)', () => {
  it('AC-D2-110: words each type like the design, with its link, values and Every value different', () => {
    expect(orders.fields.map(fieldTypeText)).toEqual(['Link → users', 'Number', 'One of a list · 4 values', 'Text · every value different']);
  });

  it('AC-D2-111: read is the widest endpoint that shows a field and write the widest that sets it; the owner field is set to the caller', () => {
    const access = tableAccess(definition, orders);
    expect(access.served).toBe(true);
    expect(access.ownerFields).toEqual(['userId']);
    expect(access.id).toEqual({ read: 'anyone', readChoices: [], write: 'nobody' });
    expect(access.fields.get('total')).toEqual({ read: 'anyone', readChoices: ['anyone', 'signedIn', 'owner', 'nobody'], write: 'signedIn' });
    // `note` is hidden on two endpoints but still shown by the open list.
    expect(access.fields.get('note')?.read).toBe('anyone');
    // The create endpoint forces userId to the caller; the update endpoint (no owner) still lets a signed-in user set it.
    expect(access.fields.get('userId')?.write).toBe('signedIn');
    const unserved = tableAccess({ name: 'shop', endpoints: [] }, orders);
    expect(unserved.served).toBe(false);
    expect(unserved.fields.get('total')).toEqual({ read: 'nobody', readChoices: ['nobody'], write: 'nobody' });
  });

  it('AC-D2-112: a read level hides the field on every wider endpoint, and Nobody hides it everywhere', () => {
    const owner = hiddenForRead(definition, 'orders', 'total', 'owner');
    expect(owner).toEqual({ list: ['total'], mine: ['note'], add: [], edit: ['note', 'total'] });
    const changed = withHidden(definition, owner);
    expect(tableAccess(changed, orders).fields.get('total')?.read).toBe('owner');
    const nobody = withHidden(definition, hiddenForRead(definition, 'orders', 'note', 'nobody'));
    expect(tableAccess(nobody, orders).fields.get('note')?.read).toBe('nobody');
    // Undo puts back exactly what each endpoint hid before, and other tables' endpoints are left alone.
    const back = withHidden(nobody, hiddenOf(definition, 'orders'));
    expect(hiddenOf(back, 'orders')).toEqual(hiddenOf(definition, 'orders'));
    expect(back.endpoints?.find((endpoint) => endpoint.id === 'other')).toEqual(definition.endpoints?.find((endpoint) => endpoint.id === 'other'));
  });

  it('AC-D2-113: moves a field within its table and keeps a default the form does not edit', () => {
    const moved = withFieldMoved(definition, 'orders', 'status', -1);
    expect(moved.collections?.[0]?.fields.map((field) => field.name)).toEqual(['userId', 'status', 'total', 'note']);
    expect(withFieldMoved(definition, 'orders', 'userId', -1).collections?.[0]?.fields).toEqual(orders.fields);
    const kept = fieldFrom({ ...draftOf({ name: 'stock', type: 'number', default: 0 }), type: 'enum', enumValues: 'a, b,, c' }, { name: 'stock', type: 'number', default: 0 });
    expect(kept).toEqual({ default: 0, name: 'stock', type: 'enum', enumValues: ['a', 'b', 'c'] });
  });
});
