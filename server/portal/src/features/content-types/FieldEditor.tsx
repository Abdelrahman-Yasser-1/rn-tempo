import { FIELD_KINDS, type FieldKind } from 'api/contract/admin/content-types.ts';
import { useTranslation } from 'react-i18next';

import { Button } from '../../shared/ui/Button.tsx';
import { SelectField, TextArea, TextField } from '../../shared/ui/Field.tsx';
import { Switch } from '../../shared/ui/Switch.tsx';
import type { Draft, DraftProblem } from './content-types.ts';
import styles from './content-types.module.css';

type Props = {
  draft: Draft;
  problem: DraftProblem | undefined;
  isFirst: boolean;
  onChange: (change: Partial<Draft>) => void;
  onMoveUp: () => void;
  onRemove: () => void;
};

export function FieldEditor({ draft, problem, isFirst, onChange, onMoveUp, onRemove }: Props) {
  const { t } = useTranslation();
  const { label, name, kind, required, options, locked, isNew } = draft;
  const title = label.trim() || t('types.newField');
  return (
    <fieldset className={styles['fieldEditor']}>
      <legend>
        <bdi>{title}</bdi>
      </legend>
      {locked ? <p className={styles['note']}>{t('types.locked')}</p> : null}
      <div className={styles['pair']}>
        <TextField
          label={t('types.label')}
          hint={t('types.labelHint')}
          error={problem === 'label' ? t('types.labelError') : undefined}
          value={label}
          maxLength={60}
          onChange={({ target }) => {
            onChange({ label: target.value });
          }}
        />
        <TextField
          label={t('types.fieldName')}
          hint={t(isNew ? 'types.fieldNameHint' : 'types.fixed')}
          error={
            problem === 'name' || problem === 'nameTaken' ? t(`types.error.${problem}`) : undefined
          }
          value={name}
          dir="ltr"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={40}
          readOnly={!isNew}
          onChange={({ target }) => {
            onChange({ name: target.value });
          }}
        />
        <SelectField
          label={t('types.kind')}
          hint={isNew ? undefined : t('types.fixed')}
          value={kind}
          disabled={!isNew}
          onChange={({ target }) => {
            onChange({ kind: target.value as FieldKind });
          }}
        >
          {FIELD_KINDS.map((one) => (
            <option key={one} value={one}>
              {t(`types.kinds.${one}`)}
            </option>
          ))}
        </SelectField>
      </div>
      {kind === 'select' ? (
        <TextArea
          label={t('types.options')}
          hint={t('types.optionsHint')}
          error={problem === 'options' ? t('types.optionsError') : undefined}
          rows={4}
          value={options}
          onChange={({ target }) => {
            onChange({ options: target.value });
          }}
        />
      ) : null}
      {locked ? null : (
        <Switch
          label={t('types.required')}
          isOn={required}
          onChange={(isOn) => {
            onChange({ required: isOn });
          }}
        />
      )}
      <div className={styles['buttons']}>
        {isFirst ? null : (
          <Button aria-label={t('types.moveUpName', { name: title })} onClick={onMoveUp}>
            {t('types.moveUp')}
          </Button>
        )}
        {locked ? null : (
          <Button aria-label={t('types.removeFieldName', { name: title })} onClick={onRemove}>
            {t('types.removeField')}
          </Button>
        )}
      </div>
    </fieldset>
  );
}
