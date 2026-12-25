import { useMutation } from '@tanstack/react-query';
import { IMAGE_TYPES, uploadMedia } from 'api/contract/admin/media.ts';
import type { Locale } from 'api/contract/content.ts';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError, request } from '../../shared/api/request.ts';
import { directionOf } from '../../shared/i18n/format.ts';
import { Button, buttonClass } from '../../shared/ui/Button.tsx';
import { TextField } from '../../shared/ui/Field.tsx';
import { useErrorText } from '../../shared/ui/Message.tsx';
import uiStyles from '../../shared/ui/ui.module.css';
import styles from './content.module.css';
import type { Picture } from './values.ts';

const MAX_BYTES = 5 * 1024 * 1024;

/** The bytes in base64. A `data:` address has them after its first comma. */
function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? (reader.result.split(',')[1] ?? '') : '');
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Cannot read the file'));
    };
    reader.readAsDataURL(file);
  });
}

type Props = {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  value: Picture | null;
  /** The language of the description. */
  locale: Locale;
  onChange: (value: Picture | null) => void;
};

export function PictureInput({ label, hint, error, value, locale, onChange }: Props) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const id = useId();
  const upload = useMutation({
    mutationFn: async (file: File) => {
      // The API would refuse it too, after all of it was sent.
      if (file.size > MAX_BYTES) {
        throw new ApiError(413);
      }
      return request(uploadMedia, { body: { data: await readBase64(file) } });
    },
    onSuccess: ({ name, width, height }) => {
      onChange({ media: name, alt: value?.alt ?? '', width, height });
    },
  });
  const status = upload.error instanceof ApiError ? upload.error.status : undefined;
  const refused = status === 400 ? t('content.pictureKind') : undefined;
  const tooLarge = status === 413 ? t('content.pictureSize') : undefined;
  const problem =
    refused ?? tooLarge ?? (upload.error ? errorText(upload.error) : undefined) ?? error;
  const action = t(value ? 'content.pictureReplace' : 'content.pictureChoose');
  return (
    <fieldset className={styles['pictureField']}>
      <legend className={uiStyles['label']}>{label}</legend>
      {value ? (
        <img
          className={styles['thumbnail']}
          src={`/api/v1/media/${encodeURIComponent(value.media)}`}
          alt=""
        />
      ) : null}
      <label className={`${buttonClass('plain')} ${styles['fileButton']}`}>
        {action}
        <input
          type="file"
          aria-label={`${label}: ${action}`}
          aria-describedby={`${id}-text`}
          aria-invalid={problem ? true : undefined}
          accept={IMAGE_TYPES.join(',')}
          disabled={upload.isPending}
          onChange={({ target }) => {
            const file = target.files?.[0];
            if (file) {
              upload.mutate(file);
            }
            // So that the same file can be chosen again after a failure.
            target.value = '';
          }}
        />
      </label>
      <span
        id={`${id}-text`}
        className={problem ? uiStyles['fieldError'] : uiStyles['hint']}
        role={problem ? 'alert' : undefined}
      >
        {upload.isPending
          ? t('content.pictureLoading')
          : (problem ?? hint ?? t('content.pictureHint'))}
      </span>
      {value ? (
        <>
          <TextField
            label={t('content.pictureAlt')}
            hint={t('content.pictureAltHint')}
            lang={locale}
            dir={directionOf(locale)}
            value={value.alt}
            maxLength={300}
            onChange={({ target }) => {
              onChange({ ...value, alt: target.value });
            }}
          />
          <div>
            <Button
              onClick={() => {
                onChange(null);
              }}
            >
              {t('content.pictureRemove')}
            </Button>
          </div>
        </>
      ) : null}
    </fieldset>
  );
}
