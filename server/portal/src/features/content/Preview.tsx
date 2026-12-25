import type { Field } from 'api/contract/admin/content-types.ts';
import type { Locale } from 'api/contract/content.ts';
import { useTranslation } from 'react-i18next';

import { directionOf } from '../../shared/i18n/format.ts';
import { Markdown } from '../../shared/markdown/Markdown.tsx';
import { isSafeUrl } from '../../shared/markdown/markdown.ts';
import styles from './content.module.css';
import { BASE, pictureOf, textOfValue, valueOf, type Value, type Values } from './values.ts';

type Read = (name: string) => Value;

function Image({ value }: { value: Value }) {
  const picture = pictureOf(value);
  return (
    picture && (
      <img
        className={styles['picture']}
        src={`/api/v1/media/${encodeURIComponent(picture.media)}`}
        alt={picture.alt}
        width={picture.width}
        height={picture.height}
      />
    )
  );
}

/** The card on the app's page "What's new". Keep it like `AnnouncementCard` in the app. */
function Announcement({ read }: { read: Read }) {
  const [title, body, button, address] = ['title', 'body', 'ctaLabel', 'ctaUrl'].map((name) =>
    textOfValue(read(name)),
  ) as [string, string, string, string];
  return (
    <>
      <Image value={read('image')} />
      <div className={styles['card']}>
        {title ? <h3>{title}</h3> : null}
        {body ? <Markdown>{body}</Markdown> : null}
        {button && isSafeUrl(address) ? (
          <span className={styles['cardButton']}>{button}</span>
        ) : null}
      </div>
    </>
  );
}

function FieldValue({ field, value }: { field: Field; value: Value }) {
  const { t } = useTranslation();
  switch (field.kind) {
    case 'markdown':
      return <Markdown>{textOfValue(value)}</Markdown>;
    case 'image':
      return <Image value={value} />;
    case 'boolean':
      return t(value === true ? 'common.yes' : 'common.no');
    default:
      return textOfValue(value);
  }
}

/** A type that the template does not know has no design in the app yet. This lists what it will get. */
function Plain({ fields, read }: { fields: readonly Field[]; read: Read }) {
  const filled = fields.filter(({ name }) => read(name) !== null);
  return (
    <dl className={styles['card']}>
      {filled.map((field) => (
        <div key={field.name}>
          <dt>{field.label}</dt>
          <dd>
            <FieldValue field={field} value={read(field.name)} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

type Props = { type: string; fields: readonly Field[]; values: Values; locale: Locale };

/** What the app gets in one language, with English where that language has nothing. */
export function Preview({ type, fields, values, locale }: Props) {
  const { t } = useTranslation();
  const read: Read = (name) => valueOf(values, locale, name) ?? valueOf(values, BASE, name);
  const borrowed = fields.filter(
    ({ name }) => valueOf(values, locale, name) === null && valueOf(values, BASE, name) !== null,
  );
  const isEmpty = fields.every(({ name }) => read(name) === null);
  const needsBoth =
    type === 'announcement' && (read('ctaLabel') === null) !== (read('ctaUrl') === null);
  return (
    <div className={styles['previewBody']}>
      {isEmpty ? (
        <p>{t('content.previewEmpty')}</p>
      ) : (
        <div className={styles['phone']} lang={locale} dir={directionOf(locale)}>
          {type === 'announcement' ? (
            <Announcement read={read} />
          ) : (
            <Plain fields={fields} read={read} />
          )}
        </div>
      )}
      {borrowed.length > 0 ? (
        <p className={styles['note']}>
          {t('content.borrowed', { fields: borrowed.map(({ label }) => label).join(', ') })}
        </p>
      ) : null}
      {needsBoth ? <p className={styles['note']}>{t('content.buttonNeedsBoth')}</p> : null}
    </div>
  );
}
