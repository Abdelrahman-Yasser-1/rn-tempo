import { describe, expect, it } from 'vitest';

import type { MediaItem } from '../api/types';
import { RUNNING, STOPPED } from '../test/fakeApi';
import { deleteWarning, fileAddress, mediaSummary, servedBase, usageOpenLabel, usageParts } from './mediaFiles';

const id = 'a'.repeat(32);
const file: MediaItem = { id, url: `/api/files/${id}`, originalName: 'tee.jpg', mime: 'image/jpeg', size: 2048, createdAt: '2026-11-18T08:00:00Z' };

describe('media helpers (T17.D2, design D6)', () => {
  it('AC-D2-73: the header line, the served path and the address an app loads', () => {
    expect(servedBase(file)).toBe('/api/files');
    expect(servedBase({ ...file, url: `/${id}` })).toBe('/');
    expect(mediaSummary({ files: 1, bytes: 2048, maxBytes: 1 }, file)).toBe('1 file · 2.0 KB · served at /api/files');
    expect(mediaSummary(undefined, undefined)).toBe('');
    expect(fileAddress(RUNNING, file)).toBe(`https://localhost:8556/api/files/${id}`);
    expect(fileAddress(STOPPED, file)).toBe(`/api/files/${id}`);
    expect(fileAddress(RUNNING, { ...file, url: 'https://cdn.test/x' })).toBe('https://cdn.test/x');
  });

  it('AC-D2-74: names each use and words the delete warning by how many there are', () => {
    expect(usageParts({ kind: 'record', collection: 'posts', id: 2, field: 'cover', label: null })).toEqual({ place: 'posts', what: 'record 2 · cover' });
    expect(usageParts({ kind: 'entry', type: 'page', id: 5, field: 'hero', title: 'Home', status: 'draft', locales: ['en'] })).toEqual({ place: 'page (content)', what: 'Home · hero' });
    expect(usageOpenLabel({ kind: 'entry', type: 'page', id: 5, field: 'hero', title: null, status: 'draft', locales: ['en'] })).toBe('Open the content entries, page entry 5');
    expect(deleteWarning(file, undefined)).toBe('tee.jpg (2.0 KB) is deleted for good. Records and entries that point at it will show a missing file.');
    expect(deleteWarning(file, 1)).toBe('tee.jpg (2.0 KB) is deleted for good. 1 record or entry points at it and will show a missing file.');
  });
});
