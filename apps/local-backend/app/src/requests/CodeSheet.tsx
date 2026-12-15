import { useEffect, useState } from 'react';

import type {
  CodeTarget,
  GeneratedCode,
  RunnerBody,
  RunnerEnvironment,
  RunnerRequest,
} from '../api/admin-api.gen';
import { errorMessage } from '../lib/errors';
import { Modal } from '../ui/Modal';
import { liveKind } from './live';
import { pieces, resolve } from './model';
import { Checkbox } from '../ui/controls';
import { Radio } from '../ui/controls';

/** The languages of the Code sheet (R12), in the order the design shows them. */
export const CODE_TARGETS: readonly { id: CodeTarget; label: string }[] = [
  { id: 'curl', label: 'cURL' },
  { id: 'fetch', label: 'fetch' },
  { id: 'axios', label: 'axios' },
  { id: 'python', label: 'Python' },
  { id: 'swift', label: 'Swift' },
  { id: 'kotlin', label: 'Kotlin' },
  { id: 'dart', label: 'Dart' },
];
/** A live request (WS or SSE) is offered in the languages that have a realtime client, as the design says (R12). */
export const LIVE_CODE_TARGETS: readonly { id: CodeTarget; label: string }[] = [
  { id: 'fetch', label: 'JavaScript' },
  { id: 'swift', label: 'Swift' },
  { id: 'kotlin', label: 'Kotlin' },
  { id: 'dart', label: 'Dart' },
];

const TARGET_KEY = 'mockyard.requests.codeTarget.v1';

/** The language picked last, kept for the user rather than per request. */
export function loadCodeTarget(): CodeTarget {
  try {
    const stored = window.localStorage.getItem(TARGET_KEY);
    return CODE_TARGETS.find((item) => item.id === stored)?.id ?? 'curl';
  } catch {
    return 'curl';
  }
}

function saveCodeTarget(target: CodeTarget) {
  try {
    window.localStorage.setItem(TARGET_KEY, target);
  } catch {
    // The choice just isn't kept.
  }
}

/** The text with each `{{variable}}` that has a plain value filled in. Secrets and missing ones stay as written. */
export function fillText(text: string, environment: RunnerEnvironment | undefined): string {
  return pieces(text)
    .map((piece) => {
      if (piece.variable === undefined) return piece.text;
      const resolved = resolve(environment, piece.variable);
      return resolved.kind === 'value' ? resolved.value : piece.text;
    })
    .join('');
}

function fillBody(body: RunnerBody, environment: RunnerEnvironment | undefined): RunnerBody {
  switch (body.kind) {
    case 'json':
    case 'text':
      return { ...body, text: fillText(body.text, environment) };
    case 'form':
      return {
        kind: 'form',
        fields: body.fields.map((field) =>
          'value' in field ? { ...field, value: fillText(field.value, environment) } : field,
        ),
      };
    case 'file':
      return body;
    case 'graphql':
      return {
        ...body,
        query: fillText(body.query, environment),
        ...(body.variables === undefined
          ? {}
          : { variables: fillText(body.variables, environment) }),
      };
  }
}

/** The request with its variables filled in from the environment, secrets left as their `{{name}}`. */
export function fillVariables(
  request: RunnerRequest,
  environment: RunnerEnvironment | undefined,
): RunnerRequest {
  return {
    ...request,
    url: fillText(request.url, environment),
    headers: request.headers.map((header) => ({
      ...header,
      value: fillText(header.value, environment),
    })),
    ...(request.body === undefined ? {} : { body: fillBody(request.body, environment) }),
  };
}

export type CodeSheetProps = Readonly<{
  /** What the request is, for the sheet's head (`POST checkout`). */
  title: string;
  request: RunnerRequest;
  environment: RunnerEnvironment | undefined;
  generate: (request: RunnerRequest, target: CodeTarget) => Promise<GeneratedCode>;
  onClose: () => void;
}>;

type Generated = { key: string; code?: GeneratedCode; error?: string };

/**
 * Copy as code (R12, T17.E4): the open request in one of seven languages, written by the engine; a live request in
 * the four with a realtime client (T17.E7). "Fill in variables"
 * swaps each `{{variable}}` for its value in the active environment; a secret always stays as its name.
 */
export function CodeSheet({ title, request, environment, generate, onClose }: CodeSheetProps) {
  const [chosen, setTarget] = useState<CodeTarget>(loadCodeTarget);
  const targets = liveKind(request.method) === undefined ? CODE_TARGETS : LIVE_CODE_TARGETS;
  // A live request keeps the language picked last when it has a realtime client, and starts in JavaScript otherwise.
  const target = targets.some((item) => item.id === chosen) ? chosen : 'fetch';
  const [fill, setFill] = useState(false);
  const [generated, setGenerated] = useState<Generated>();
  const [copied, setCopied] = useState<'done' | 'failed'>();
  const sent = fill ? fillVariables(request, environment) : request;
  const key = `${target} ${JSON.stringify(sent)}`;

  useEffect(() => {
    let current = true;
    generate(sent, target).then(
      (code) => {
        if (current) setGenerated({ key, code });
      },
      (failure: unknown) => {
        if (current) setGenerated({ key, error: errorMessage(failure) });
      },
    );
    return () => {
      current = false;
    };
    // `key` stands for `sent` and `target`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const shown = generated?.key === key ? generated : undefined;
  const pick = (next: CodeTarget) => {
    setTarget(next);
    saveCodeTarget(next);
    setCopied(undefined);
  };
  const copy = () => {
    const code = shown?.code?.code;
    if (code === undefined) return;
    navigator.clipboard.writeText(code).then(
      () => {
        setCopied('done');
      },
      () => {
        setCopied('failed');
      },
    );
  };

  return (
    <Modal title={`Copy ${title} as code`} onClose={onClose} wide>
      <div className="runner-code-sheet">
        <div className="runner-view-tools">
          <div className="runner-body-kinds" role="radiogroup" aria-label="Language">
            {targets.map((item) => (
              <label key={item.id} className={target === item.id ? 'on' : undefined}>
                <Radio
                  name="runner-code-target"
                  checked={target === item.id}
                  onChange={() => {
                    pick(item.id);
                  }}
                />
                {item.label}
              </label>
            ))}
          </div>
          <label className="runner-code-fill">
            <Checkbox
              checked={fill}
              onChange={(event) => {
                setFill(event.target.checked);
                setCopied(undefined);
              }}
            />
            Fill in variables
          </label>
        </div>
        {shown === undefined ? (
          <p className="runner-muted">Writing the code…</p>
        ) : shown.error !== undefined ? (
          <p role="alert" className="runner-error">
            The code could not be written: {shown.error}
          </p>
        ) : (
          <pre className="runner-pre runner-code-out" aria-label="Code" tabIndex={0}>
            {shown.code?.code}
          </pre>
        )}
        {fill && (
          <p className="runner-muted">
            Secrets stay as their {'{{name}}'}, so no secret is copied.
          </p>
        )}
        <div className="runner-code-foot">
          {shown?.code !== undefined && (
            <span className="runner-muted runner-code-label">{shown.code.label}</span>
          )}
          {copied === 'done' && <span role="status">Copied.</span>}
          {copied === 'failed' && <span role="alert">The clipboard refused the code.</span>}
          <button
            type="button"
            className="primary"
            disabled={shown?.code === undefined}
            onClick={copy}
          >
            Copy
          </button>
        </div>
      </div>
    </Modal>
  );
}
