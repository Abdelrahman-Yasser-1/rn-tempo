import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  addContentType,
  fieldNameInput,
  removeContentType,
  updateContentType,
  type Field,
  type FieldKind,
} from 'api/contract/admin/content-types.ts';

import { request } from '../../shared/api/request.ts';
import type { ContentType } from '../content/content.ts';

/** A field while somebody edits it. `options` is one text with a line for each. */
export type Draft = {
  key: string;
  name: string;
  kind: FieldKind;
  label: string;
  required: boolean;
  options: string;
  locked: boolean;
  /** Its name and kind can still be chosen. */
  isNew: boolean;
};

export const toDraft = ({ options = [], ...field }: Field): Draft => ({
  ...field,
  key: field.name,
  options: options.join('\n'),
  isNew: false,
});

const linesOf = (text: string) => [
  ...new Set(
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  ),
];

const toInput = ({ name, kind, label, required, options }: Draft) => ({
  name: name.trim(),
  kind,
  label: label.trim(),
  required,
  ...(kind === 'select' ? { options: linesOf(options) } : {}),
});

export type DraftProblem = 'name' | 'nameTaken' | 'label' | 'options';

/** What the API would refuse, for each field by its key. */
export function problemsOf(drafts: readonly Draft[]): ReadonlyMap<string, DraftProblem> {
  const problems = new Map<string, DraftProblem>();
  for (const draft of drafts) {
    const { name, label, options, kind } = toInput(draft);
    if (!fieldNameInput.safeParse(name).success) {
      problems.set(draft.key, 'name');
    } else if (drafts.some((other) => other.key !== draft.key && other.name.trim() === name)) {
      problems.set(draft.key, 'nameTaken');
    } else if (label === '') {
      problems.set(draft.key, 'label');
    } else if (kind === 'select' && options?.length === 0) {
      problems.set(draft.key, 'options');
    }
  }
  return problems;
}

function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['content'] });
}

/** Every type needs a field, and nearly all of them start with a title. */
const FIRST_FIELD = { name: 'title', kind: 'text', label: 'Title', required: true } as const;

export function useAddType() {
  return useMutation({
    mutationFn: (name: string) =>
      request(addContentType, { body: { name, fields: [FIRST_FIELD] } }),
    onSuccess: useRefresh(),
  });
}

export function useSaveType(name: string) {
  return useMutation({
    mutationFn: ({ seen, drafts }: { seen: ContentType; drafts: readonly Draft[] }) =>
      request(updateContentType, {
        params: { name },
        body: { seen: seen.fields, fields: drafts.map(toInput) },
      }),
    onSuccess: useRefresh(),
  });
}

export function useRemoveType(name: string) {
  return useMutation({
    mutationFn: () => request(removeContentType, { params: { name } }),
    onSuccess: useRefresh(),
  });
}
