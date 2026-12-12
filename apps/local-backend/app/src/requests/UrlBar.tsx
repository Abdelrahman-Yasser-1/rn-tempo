import { useRef, type ClipboardEvent } from 'react';

import type { RunnerEnvironment } from '../api/admin-api.gen';
import { shortcutLabel } from '../commands/registry';
import { METHOD_HINT, METHODS, pieces, resolve } from './model';

export type UrlBarProps = Readonly<{
  method: string;
  url: string;
  environment: RunnerEnvironment | undefined;
  environmentName: string;
  sending: boolean;
  canSend: boolean;
  dirty: boolean;
  onMethod: (method: string) => void;
  onUrl: (url: string) => void;
  /** A pasted cURL command, which replaces the request. */
  onCurl: (command: string) => void;
  onSend: () => void;
  onSave: () => void;
  canSave: boolean;
  /** Copies the request as a cURL command; `copied` says how the last copy went. */
  onCopyCurl: () => void;
  copied?: 'copying' | 'done' | 'failed' | undefined;
  /** Opens the Code sheet, the request in another language (R12). */
  onCode: () => void;
}>;

/** What a variable resolves to, in the words of the chip under the bar (R2). */
function chipText(
  environment: RunnerEnvironment | undefined,
  environmentName: string,
  name: string,
): { text: string; missing: boolean } {
  const resolved = resolve(environment, name);
  if (resolved.kind === 'value')
    return {
      text: `${name} → ${resolved.value === '' ? '(empty)' : resolved.value}`,
      missing: false,
    };
  if (resolved.kind === 'secret') return { text: `${name} → ••••••`, missing: false };
  return { text: `${name} → not set in ${environmentName}`, missing: true };
}

/**
 * The request line (R1, R2): the method, the URL with its `{{variables}}` coloured by whether the environment has a
 * value, Send, Save, Copy as cURL and Code. A pasted cURL command becomes the request.
 */
export function UrlBar(props: UrlBarProps) {
  const { method, url, environment, environmentName } = props;
  const mirror = useRef<HTMLDivElement>(null);
  const parts = pieces(url);
  const names = [
    ...new Set(parts.flatMap((part) => (part.variable === undefined ? [] : [part.variable]))),
  ];
  const known = (METHODS as readonly string[]).includes(method);
  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text');
    if (/^\s*curl\s/i.test(text)) {
      event.preventDefault();
      props.onCurl(text.trim());
    }
  };
  return (
    <div className="runner-urlbar-wrap">
      <div className="runner-urlbar">
        {props.dirty && <span className="runner-dot" aria-label="Unsaved edits" />}
        <select
          className={`runner-method-pick m-${method.toLowerCase()}`}
          aria-label="Method"
          value={method}
          onChange={(event) => {
            props.onMethod(event.target.value);
          }}
        >
          {!known && <option value={method}>{method}</option>}
          {METHODS.map((item) => (
            <option key={item} value={item} title={METHOD_HINT[item]}>
              {item}
            </option>
          ))}
        </select>
        <div className="runner-url">
          <div ref={mirror} className="runner-url-mirror" aria-hidden="true">
            {parts.map((part, index) =>
              part.variable === undefined ? (
                <span key={index}>{part.text}</span>
              ) : (
                <span
                  key={index}
                  className={
                    resolve(environment, part.variable).kind === 'missing'
                      ? 'runner-var missing'
                      : 'runner-var'
                  }
                >
                  {part.text}
                </span>
              ),
            )}
          </div>
          <input
            aria-label="URL"
            spellCheck={false}
            autoComplete="off"
            placeholder="{{baseUrl}}/path, or paste a cURL command"
            value={url}
            onChange={(event) => {
              props.onUrl(event.target.value);
            }}
            onScroll={(event) => {
              if (mirror.current) mirror.current.scrollLeft = event.currentTarget.scrollLeft;
            }}
            onPaste={paste}
          />
        </div>
        <button
          type="button"
          className="primary runner-send"
          disabled={!props.canSend || props.sending || url.trim() === ''}
          onClick={props.onSend}
        >
          {props.sending ? 'Sending…' : 'Send'}
          <kbd aria-hidden="true">{shortcutLabel({ key: 'Enter' })}</kbd>
        </button>
        {props.canSave && (
          <button type="button" onClick={props.onSave}>
            Save
          </button>
        )}
        <button
          type="button"
          disabled={url.trim() === '' || props.copied === 'copying'}
          onClick={props.onCopyCurl}
          title={`Copy as cURL (${shortcutLabel({ key: 'C', shift: true })})`}
        >
          {props.copied === 'done'
            ? 'Copied'
            : props.copied === 'failed'
              ? 'Copy failed'
              : 'Copy as cURL'}
        </button>
        <button
          type="button"
          disabled={url.trim() === ''}
          onClick={props.onCode}
          title={`Copy as code (${shortcutLabel({ key: 'K', shift: true })})`}
        >
          Code
        </button>
      </div>
      {names.length > 0 && (
        <ul className="runner-chips" aria-label="Variables in the URL">
          {names.map((name) => {
            const chip = chipText(environment, environmentName, name);
            return (
              <li key={name} className={chip.missing ? 'missing' : undefined}>
                {chip.text}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
