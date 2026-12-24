import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import { ApiError } from '../../shared/api/request.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog.tsx';
import { Conflict, ErrorNotice, Notice, QueryView } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { UnsavedChanges } from '../../shared/ui/UnsavedChanges.tsx';
import { useContentTypes, type ContentType } from '../content/content.ts';
import { typeLabel } from '../content/values.ts';
import {
  problemsOf,
  toDraft,
  useRemoveType,
  useSaveType,
  type Draft,
  type DraftProblem,
} from './content-types.ts';
import styles from './content-types.module.css';
import { FieldEditor } from './FieldEditor.tsx';

const NO_PROBLEMS: ReadonlyMap<string, DraftProblem> = new Map();

const emptyField = (): Draft => ({
  key: crypto.randomUUID(),
  name: '',
  kind: 'text',
  label: '',
  required: false,
  options: '',
  locked: false,
  isNew: true,
});

function TypeEditor({ type }: { type: ContentType }) {
  const { t } = useTranslation();
  const save = useSaveType(type.name);
  // As in the entry editor: what somebody types belongs to the fields they started from.
  const [edit, setEdit] = useState<{ base: ContentType; drafts: readonly Draft[] }>();
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const { base, drafts } = edit ?? { base: type, drafts: type.fields.map(toDraft) };
  const isConflict = save.error instanceof ApiError && save.error.status === 409;

  function set(next: readonly Draft[]) {
    if (!save.isPending) {
      save.reset();
    }
    setEdit({ base, drafts: next });
  }

  function moveUp(index: number) {
    const next = [...drafts];
    next.splice(index - 1, 0, ...next.splice(index, 1));
    set(next);
  }

  const drop = () => {
    save.reset();
    setProblems(NO_PROBLEMS);
    setEdit(undefined);
  };

  return (
    <form
      className={styles['form']}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const found = problemsOf(drafts);
        setProblems(found);
        if (found.size === 0) {
          save.mutate(
            { seen: base, drafts },
            {
              onSuccess: () => {
                setEdit(undefined);
              },
            },
          );
        }
      }}
    >
      <Section title={t('types.fields')}>
        {drafts.map((draft, index) => (
          <FieldEditor
            key={draft.key}
            draft={draft}
            problem={problems.get(draft.key)}
            isFirst={index === 0}
            onChange={(change) => {
              set(drafts.map((one) => (one.key === draft.key ? { ...one, ...change } : one)));
            }}
            onMoveUp={() => {
              moveUp(index);
            }}
            onRemove={() => {
              set(drafts.filter(({ key }) => key !== draft.key));
            }}
          />
        ))}
        <div>
          <Button
            onClick={() => {
              set([...drafts, emptyField()]);
            }}
          >
            {t('types.addField')}
          </Button>
        </div>
      </Section>
      {problems.size > 0 ? <Notice tone="error">{t('errors.fields')}</Notice> : null}
      {isConflict ? <Conflict onLoad={drop} /> : <ErrorNotice error={save.error} />}
      {save.isSuccess && !edit ? <Notice tone="success">{t('types.saved')}</Notice> : null}
      {edit ? <UnsavedChanges isSaving={save.isPending} onDiscard={drop} /> : null}
    </form>
  );
}

function RemoveType({ type }: { type: ContentType }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useRemoveType(type.name);
  const [isAsking, setIsAsking] = useState(false);
  const label = typeLabel(type.name);
  if (type.fields.some(({ locked }) => locked)) {
    return null;
  }
  return (
    <Section title={t('types.remove')}>
      <p>{t(type.entries > 0 ? 'types.hasEntries' : 'types.removeText')}</p>
      <ErrorNotice error={remove.error} />
      <div>
        <Button
          disabled={type.entries > 0}
          onClick={() => {
            setIsAsking(true);
          }}
        >
          {t('types.remove')}
        </Button>
      </div>
      {isAsking ? (
        <ConfirmDialog
          title={t('types.removeTitle', { name: label })}
          confirm={t('types.remove')}
          isBusy={remove.isPending}
          onConfirm={() => {
            remove.mutate(undefined, {
              onSuccess: () => void navigate('/content-types', { replace: true }),
              onError: () => {
                setIsAsking(false);
              },
            });
          }}
          onCancel={() => {
            setIsAsking(false);
          }}
        >
          <p>{t('types.removeText')}</p>
        </ConfirmDialog>
      ) : null}
    </Section>
  );
}

export function ContentTypePage() {
  const { t } = useTranslation();
  const name = useParams()['name'] ?? '';
  const types = useContentTypes();
  return (
    <Page title={typeLabel(name)} lead={<Link to="/content-types">{t('types.back')}</Link>}>
      <QueryView query={types}>
        {({ items }) => {
          const type = items.find((one) => one.name === name);
          return type ? (
            <>
              <TypeEditor type={type} />
              <RemoveType type={type} />
            </>
          ) : (
            <Notice tone="error">{t('errors.notFound')}</Notice>
          );
        }}
      </QueryView>
    </Page>
  );
}
