import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { RunnerResponse } from '../api/admin-api.gen';

import { queryJsonPath } from './jsonPath';
import { matchesOf, parseJson, previewKind, treeLines, type TreeLine } from './jsonTree';
import { contentTypeOf, formatSize, prettyBody } from './model';
import { Radio } from '../ui/controls';

const BODY_VIEWS = [
  { id: 'pretty', label: 'Pretty' },
  { id: 'raw', label: 'Raw' },
  { id: 'tree', label: 'Tree' },
  { id: 'preview', label: 'Preview' },
] as const;
type BodyView = (typeof BODY_VIEWS)[number]['id'];

/** Text with every match of `query` marked; the current one gets its own class so it can be told apart. */
function marked(text: string, query: string, current: number): ReactNode {
  const starts = matchesOf(text, query);
  if (starts.length === 0) return text;
  const out: ReactNode[] = [];
  let at = 0;
  starts.forEach((start, index) => {
    out.push(<Fragment key={`t${String(index)}`}>{text.slice(at, start)}</Fragment>);
    out.push(
      <mark
        key={`m${String(index)}`}
        className={index === current ? 'runner-mark current' : 'runner-mark'}
      >
        {text.slice(start, start + query.length)}
      </mark>,
    );
    at = start + query.length;
  });
  out.push(<Fragment key="end">{text.slice(at)}</Fragment>);
  return out;
}

function Tree({
  root,
  query,
  onCopy,
}: {
  root: unknown;
  query: string;
  onCopy: (path: string) => void;
}) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const lines = useMemo(() => treeLines(root, closed), [root, closed]);
  const hit = (line: TreeLine) =>
    query !== '' && `${line.label ?? ''} ${line.value}`.toLowerCase().includes(query.toLowerCase());
  return (
    <ul className="runner-tree" aria-label="Response tree">
      {lines.map((line) => {
        const branch = line.kind === 'object' || line.kind === 'array';
        const open = !closed.has(line.path);
        return (
          <li
            key={line.path}
            className={hit(line) ? 'hit' : undefined}
            style={{ paddingLeft: `${String(line.depth * 16)}px` }}
          >
            {branch ? (
              <button
                type="button"
                className="runner-tree-toggle"
                aria-expanded={open}
                aria-label={`${open ? 'Fold' : 'Unfold'} ${line.path}`}
                onClick={() => {
                  setClosed((previous) => {
                    const next = new Set(previous);
                    if (next.has(line.path)) next.delete(line.path);
                    else next.add(line.path);
                    return next;
                  });
                }}
              >
                {open ? '▾' : '▸'}
              </button>
            ) : (
              <span className="runner-tree-toggle" aria-hidden="true" />
            )}
            {line.label !== undefined && <span className="runner-tree-key">{line.label}</span>}
            {line.label !== undefined && <span aria-hidden="true">: </span>}
            {branch ? (
              <span className="runner-tree-type">
                {line.kind} · {line.children} {line.kind === 'array' ? 'items' : 'keys'}
              </span>
            ) : (
              <>
                <button
                  type="button"
                  className={`runner-tree-value ${line.kind}`}
                  title={`Copy the path ${line.path}`}
                  onClick={() => {
                    onCopy(line.path);
                  }}
                >
                  {line.value}
                </button>
                <span className="runner-tree-type">{line.kind}</span>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Preview({ response }: { response: RunnerResponse }) {
  const type = contentTypeOf(response.headers);
  const kind = previewKind(type, response.encoding);
  if (kind === 'html')
    return (
      <iframe className="runner-preview" title="HTML preview" sandbox="" srcDoc={response.body} />
    );
  if (kind === 'image' || kind === 'svg')
    return (
      <img
        className="runner-preview-image"
        alt="Image the response holds"
        src={`data:${type};${kind === 'svg' && response.encoding === 'utf8' ? 'utf8,' + encodeURIComponent(response.body) : 'base64,' + response.body}`}
      />
    );
  return (
    <p className="runner-muted">
      Preview draws HTML pages and images. This body is {type === '' ? 'of no stated type' : type}.
    </p>
  );
}

export type ResponseBodyProps = Readonly<{ response: RunnerResponse }>;

/** The body of a response (R8): Pretty, Raw, Tree and Preview, with a search and a path you can copy. */
export function ResponseBody({ response }: ResponseBodyProps) {
  const pretty = prettyBody(response);
  const json = useMemo(
    () => (response.encoding === 'utf8' ? parseJson(response.body) : undefined),
    [response],
  );
  const [view, setView] = useState<BodyView>('pretty');
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const filtered = useMemo(
    () =>
      view === 'pretty' && json !== undefined && filter.trim() !== ''
        ? queryJsonPath(json.value, filter)
        : undefined,
    [view, json, filter],
  );
  const text =
    view === 'raw'
      ? response.body
      : filtered !== undefined && 'matches' in filtered
        ? JSON.stringify(filtered.matches, null, 2)
        : (pretty ?? '');
  const count = view === 'pretty' || view === 'raw' ? matchesOf(text, query).length : 0;
  const copy = (path: string) => {
    void navigator.clipboard.writeText(path).then(
      () => {
        setCopied(`Copied ${path}`);
      },
      () => {
        setCopied(`Path: ${path}`);
      },
    );
  };
  const pre = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const mark = pre.current?.querySelector('.runner-mark.current');
    if (mark instanceof HTMLElement && typeof mark.scrollIntoView === 'function')
      mark.scrollIntoView({ block: 'nearest' });
  }, [current, query, view]);
  const step = (by: number) => {
    if (count > 0) setCurrent((previous) => (previous + by + count) % count);
  };

  return (
    <div className="runner-response-body">
      <div className="runner-view-tools">
        <div className="runner-body-kinds" role="radiogroup" aria-label="Body view">
          {BODY_VIEWS.map((item) => (
            <label key={item.id} className={view === item.id ? 'on' : undefined}>
              <Radio
                name="runner-body-view"
                checked={view === item.id}
                disabled={item.id === 'tree' && json === undefined}
                onChange={() => {
                  setView(item.id);
                  setCurrent(0);
                }}
              />
              {item.label}
            </label>
          ))}
        </div>
        {(view === 'pretty' || view === 'raw' || view === 'tree') && pretty !== null && (
          <span className="runner-search">
            <input
              type="search"
              aria-label="Search the body"
              placeholder="Search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setCurrent(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  step(event.shiftKey ? -1 : 1);
                }
              }}
            />
            {query !== '' && view !== 'tree' && (
              <span className="runner-muted" aria-live="polite">
                {count === 0 ? 'No match' : `${String(current + 1)} of ${String(count)}`}
              </span>
            )}
          </span>
        )}
        {view === 'pretty' && json !== undefined && (
          <span className="runner-search runner-jsonpath">
            <input
              type="search"
              aria-label="Filter with a JSONPath"
              placeholder="$.items[*].id"
              spellCheck={false}
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setCurrent(0);
              }}
            />
          </span>
        )}
        {response.truncated && <span className="runner-muted">Cut at 16 MB.</span>}
      </div>
      {filtered !== undefined && (
        <p
          className={'error' in filtered ? 'runner-jsonpath-note error' : 'runner-jsonpath-note'}
          role="status"
        >
          {'error' in filtered
            ? `${filtered.error} Write it like $.items[*].id or $.items[?(@.price < 10)].`
            : filtered.matches.length === 1
              ? '1 match, shown as a list.'
              : `${String(filtered.matches.length)} matches, shown as a list.`}
        </p>
      )}
      {view === 'preview' ? (
        <Preview response={response} />
      ) : pretty === null ? (
        <p className="runner-muted">
          The body is {formatSize(response.size)} of binary data. Preview shows it if it is an
          image.
        </p>
      ) : view === 'tree' && json !== undefined ? (
        <>
          <Tree root={json.value} query={query} onCopy={copy} />
          <p className="runner-status-line" role="status">
            {copied ?? 'Choose a value to copy its path, for a check or a variable.'}
          </p>
        </>
      ) : (
        <pre ref={pre} className="runner-pre" aria-label="Response body">
          {marked(text, query, current)}
        </pre>
      )}
    </div>
  );
}
