import { LOCALES, type Locale } from 'api/contract/content.ts';
import { TOPICS, type Topic } from 'api/contract/notifications.ts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';

import { directionOf } from '../../shared/i18n/format.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Choices } from '../../shared/ui/Choices.tsx';
import { SelectField, TextArea, TextField } from '../../shared/ui/Field.tsx';
import { LanguagePicker } from '../../shared/ui/LanguagePicker.tsx';
import { LeaveQuestion } from '../../shared/ui/LeaveQuestion.tsx';
import { ErrorNotice, Notice } from '../../shared/ui/Message.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { Section } from '../../shared/ui/Section.tsx';
import { check, draftText, EMPTY, filledTexts, isFilled, type Draft } from './draft.ts';
import styles from './notifications.module.css';
import { useSend } from './notifications.ts';
import { PersonPicker } from './PersonPicker.tsx';
import { Preview } from './Preview.tsx';
import { SendDialog } from './SendDialog.tsx';

export function ComposePage() {
  const { t } = useTranslation();
  const send = useSend();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [locale, setLocale] = useState<Locale>('en');
  const [isTried, setIsTried] = useState(false);
  const [isAsking, setIsAsking] = useState(false);

  if (send.isSuccess) {
    return <Navigate to={`/notifications/${send.data.id}`} state={{ isSent: true }} replace />;
  }

  const checked = check(draft);
  // Nothing is wrong before somebody tried to send. After that, a field is fine as soon as it is.
  const refused: ReadonlySet<string> = isTried ? checked.refused : new Set();
  const refusedIn = (of: ReadonlySet<string>) =>
    LOCALES.filter((one) => of.has(`${one}.title`) || of.has(`${one}.body`));
  const texts = filledTexts(draft);
  const text = draftText(draft, locale);
  const change = (part: Partial<Draft>) => {
    send.reset();
    setDraft({ ...draft, ...part });
  };
  const write = (part: Partial<typeof text>) => {
    change({ texts: { ...draft.texts, [locale]: { ...text, ...part } } });
  };
  const close = () => {
    setIsAsking(false);
  };

  function submit() {
    setIsTried(true);
    const wrong = refusedIn(checked.refused);
    if (wrong[0] && !wrong.includes(locale)) {
      setLocale(wrong[0]);
    }
    setIsAsking(checked.notification !== undefined);
  }

  const shared = { lang: locale, dir: directionOf(locale) };
  return (
    <Page
      title={t('notifications.write')}
      lead={<Link to="/notifications">{t('notifications.back')}</Link>}
    >
      <Section title={t('notifications.who')}>
        <Choices
          label={t('notifications.to')}
          options={[
            ['everybody', t('notifications.everybody')],
            ['one', t('notifications.onePerson')],
          ]}
          chosen={draft.audience}
          onChoose={(audience) => {
            change({ audience });
          }}
        />
        {draft.audience === 'one' ? (
          <PersonPicker
            person={draft.person}
            error={refused.has('to') ? t('notifications.toError') : undefined}
            onChoose={(person) => {
              change({ person });
            }}
          />
        ) : null}
      </Section>
      <div className={styles['editor']}>
        <form
          className={styles['form']}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Section title={t('notifications.what')}>
            <SelectField
              label={t('notifications.topic')}
              hint={t(`notifications.topicHints.${draft.topic}`)}
              value={draft.topic}
              onChange={({ target }) => {
                change({ topic: target.value as Topic });
              }}
            >
              {TOPICS.map((topic) => (
                <option key={topic} value={topic}>
                  {t(`notifications.topics.${topic}`)}
                </option>
              ))}
            </SelectField>
            <LanguagePicker
              chosen={locale}
              isFilled={(one) => isFilled(draft, one)}
              refused={new Set(refusedIn(refused))}
              onChoose={setLocale}
            />
            <TextField
              {...shared}
              key={`${locale}.title`}
              label={t('notifications.name')}
              error={refused.has(`${locale}.title`) ? t('notifications.titleError') : undefined}
              value={text.title}
              maxLength={100}
              onChange={({ target }) => {
                write({ title: target.value });
              }}
            />
            <TextArea
              {...shared}
              key={`${locale}.body`}
              label={t('notifications.body')}
              error={refused.has(`${locale}.body`) ? t('notifications.bodyError') : undefined}
              value={text.body}
              rows={5}
              maxLength={1000}
              onChange={({ target }) => {
                write({ body: target.value });
              }}
            />
            <TextField
              label={t('notifications.linkLabel')}
              hint={t('notifications.linkHint')}
              error={refused.has('link') ? t('notifications.linkError') : undefined}
              dir="ltr"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              value={draft.link}
              maxLength={200}
              onChange={({ target }) => {
                change({ link: target.value });
              }}
            />
          </Section>
          {refused.size > 0 ? (
            <Notice tone="error">{t('notifications.incomplete')}</Notice>
          ) : (
            <ErrorNotice error={send.error} />
          )}
          <div>
            <Button type="submit" look="primary" disabled={send.isPending}>
              {t('notifications.send')}
            </Button>
          </div>
        </form>
        <div className={styles['preview']}>
          <Section title={t('notifications.preview')}>
            <Preview texts={texts} locale={locale} />
          </Section>
        </div>
      </div>
      {draft === EMPTY ? null : <LeaveQuestion />}
      {isAsking && checked.notification ? (
        <SendDialog
          notification={checked.notification}
          name={draft.audience === 'one' ? draft.person?.name : undefined}
          isBusy={send.isPending}
          onConfirm={() => {
            if (checked.notification) {
              send.mutate(checked.notification, { onError: close });
            }
          }}
          onCancel={close}
        />
      ) : null}
    </Page>
  );
}
