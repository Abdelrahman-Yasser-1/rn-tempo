import { useRef, useState, type ClipboardEvent } from 'react';

import type { RunnerEnvironment } from '../api/admin-api.gen';
import { shortcutLabel } from '../commands/registry';
import { ContextMenu, menuPosition, type MenuItem, type MenuPosition } from '../components/ContextMenu';
import { LIVE_HINT, LIVE_METHODS } from './live';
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
  /** For a live request (WS or SSE), where its connection stands: Send then reads Connect or Disconnect. */
  live?: 'idle' | 'opening' | 'open' | undefined;
}>;

/** The words on the Send button: Send for a request, Connect or Disconnect for a live one. */
function sendLabel(sending: boolean, live: UrlBarProps['live']): string {
  if (live === undefined) return sending ? 'Sending…' : 'Send';
  if (live === 'opening') return 'Connecting…';
  return live === 'open' ? 'Disconnect' : 'Connect';
}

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
  if (resolved.kind === 'dynamic')
    return { text: `${name} → ${resolved.description}`, missing: false };
  if (name.startsWith('$')) return { text: `${name} → not a dynamic variable`, missing: true };
  return { text: `${name} → not set in ${environmentName}`, missing: true };
}

/**
 * The request line (R1, R2): the method, the URL with its `{{variables}}` coloured by whether the environment has a
 * value, Send, Save, Copy as cURL and Code. A pasted cURL command becomes the request.
 */
export function UrlBar(props: UrlBarProps) {
  const { method, url, environment, environmentName } = props;
  const [codeMenu, setCodeMenu] = useState<{ position: MenuPosition; trigger: HTMLElement } | null>(null);
  const codeItems: MenuItem[] = [
    { id: 'curl', label: 'Copy as cURL', shortcut: shortcutLabel({ key: 'C', shift: true }), onSelect: props.onCopyCurl },
    { id: 'code', label: 'Other languages…', shortcut: shortcutLabel({ key: 'K', shift: true }), onSelect: props.onCode },
  ];
  const mirror = useRef<HTMLDivElement>(null);
  const parts = pieces(url);
  const names = [
    ...new Set(parts.flatMap((part) => (part.variable === undefined ? [] : [part.variable]))),
  ];
  const known = [...METHODS, ...LIVE_METHODS].some((item) => item === method);
  const { live } = props;
  const blocked =
    live === undefined
      ? !props.canSend || props.sending || url.trim() === ''
      : live === 'opening' || (live === 'idle' && (!props.canSend || url.trim() === ''));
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
          <optgroup label="HTTP">
            {METHODS.map((item) => (
              <option key={item} value={item} title={METHOD_HINT[item]}>
                {item}
              </option>
            ))}
          </optgroup>
          <optgroup label="Live">
            {LIVE_METHODS.map((item) => (
              <option key={item} value={item} title={LIVE_HINT[item]}>
                {item}
              </option>
            ))}
          </optgroup>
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
          disabled={blocked}
          onClick={props.onSend}
        >
          {sendLabel(props.sending, live)}
          <kbd aria-hidden="true">{shortcutLabel({ key: 'Enter' })}</kbd>
        </button>
        {props.canSave && (
          <button type="button" onClick={props.onSave}>
            Save
          </button>
        )}
        {/* Code holds Copy as cURL and the other languages; the layout switch is in the response (UX-15). */}
        <button
          type="button"
          disabled={url.trim() === '' || props.copied === 'copying'}
          aria-haspopup={live === undefined ? 'menu' : undefined}
          aria-expanded={live === undefined ? codeMenu !== null : undefined}
          onClick={(event) => {
            if (live !== undefined) props.onCode();
            else setCodeMenu({ position: menuPosition(event.currentTarget), trigger: event.currentTarget });
          }}
          title={`Copy as code (${shortcutLabel({ key: 'K', shift: true })})`}
        >
          {props.copied === 'done' ? 'Copied' : props.copied === 'failed' ? 'Copy failed' : 'Code'}
        </button>
        <ContextMenu
          label="Code"
          items={codeMenu === null ? [] : codeItems}
          position={codeMenu?.position ?? null}
          returnFocus={codeMenu?.trigger}
          onClose={() => {
            setCodeMenu(null);
          }}
        />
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
