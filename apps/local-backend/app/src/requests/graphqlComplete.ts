import type { RunnerGraphqlSchema } from '../api/admin-api.gen';

/**
 * Schema completion in the GraphQL query editor (T17.E7, design 12 "Body · GraphQL"): Ctrl+Space offers the fields of
 * the type the cursor stands in, read from the SDL that Load schema fetched. The engine prints the SDL with graphql-js,
 * so a small reader of that layout is enough and the app needs no GraphQL library.
 */

export interface GraphqlField {
  name: string;
  /** The field's type as written, such as `[CartItem!]!`. */
  type: string;
  /** The arguments as one line, such as `(id: ID!)`, or `''`. */
  args: string;
}

export interface GraphqlType {
  kind: 'type' | 'interface' | 'union';
  fields: GraphqlField[];
  /** The members of a union. */
  members: string[];
}

export interface GraphqlIndex {
  types: Map<string, GraphqlType>;
  roots: { query?: string; mutation?: string; subscription?: string };
}

export interface GraphqlSuggestion {
  label: string;
  detail: string;
}

export interface GraphqlCompletion {
  /** The text from `from` to `to` (the word typed so far) is replaced by the chosen label. */
  from: number;
  to: number;
  items: GraphqlSuggestion[];
}

const NAME = /[_A-Za-z0-9]/;
const KEYWORDS = ['query', 'mutation', 'subscription', 'fragment'];

/** Takes descriptions and comments out of SDL, keeping its line breaks. */
function stripDescriptions(sdl: string): string {
  return sdl
    .replace(/"""[\s\S]*?"""/g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/"(?:[^"\\\n]|\\.)*"/g, (match) => ' '.repeat(match.length))
    .replace(/#[^\n]*/g, '');
}

/** The text between the bracket at `open` and its partner, and the index after the partner. */
function balanced(
  text: string,
  open: number,
  start: string,
  end: string,
): { inner: string; next: number } {
  let depth = 0;
  for (let index = open; index < text.length; index++) {
    if (text[index] === start) depth++;
    else if (text[index] === end) {
      depth--;
      if (depth === 0) return { inner: text.slice(open + 1, index), next: index + 1 };
    }
  }
  return { inner: text.slice(open + 1), next: text.length };
}

function fieldsOfBody(body: string): GraphqlField[] {
  const fields: GraphqlField[] = [];
  let index = 0;
  while (index < body.length) {
    const rest = body.slice(index);
    const name = /^\s*([_A-Za-z][_A-Za-z0-9]*)/.exec(rest);
    if (name === null) break;
    index += name[0].length;
    let args = '';
    const paren = /^\s*\(/.exec(body.slice(index));
    if (paren !== null) {
      const { inner, next } = balanced(body, index + paren[0].length - 1, '(', ')');
      // graphql-js prints the arguments on one line, or one to a line when any has a description.
      const parts = inner
        .split('\n')
        .map((part) => part.trim())
        .filter((part) => part !== '');
      args = `(${parts.join(', ').replace(/,\s*,/g, ',')})`;
      index = next;
    }
    const type = /^\s*:\s*([[\]_A-Za-z0-9!]+)/.exec(body.slice(index));
    if (type === null) break;
    index += type[0].length;
    fields.push({ name: name[1] ?? '', type: type[1] ?? '', args });
    // Skip directives such as @deprecated(reason: "…") up to the next line.
    const line = body.indexOf('\n', index);
    const directive = body.slice(index, line === -1 ? undefined : line);
    const open = directive.indexOf('(');
    index =
      open === -1
        ? line === -1
          ? body.length
          : line
        : balanced(body, index + open, '(', ')').next;
  }
  return fields;
}

/** Reads the object, interface and union types of a schema's SDL. */
export function indexSchema(schema: RunnerGraphqlSchema): GraphqlIndex {
  const sdl = stripDescriptions(schema.sdl);
  const types = new Map<string, GraphqlType>();
  const head = /\b(type|interface|union|input|enum|extend\s+type)\s+([_A-Za-z][_A-Za-z0-9]*)/g;
  for (let match = head.exec(sdl); match !== null; match = head.exec(sdl)) {
    const kind = match[1] ?? '';
    const name = match[2] ?? '';
    const after = head.lastIndex;
    if (kind === 'union') {
      const line = sdl.slice(
        after,
        sdl.indexOf('\n', after) === -1 ? undefined : sdl.indexOf('\n', after),
      );
      const members = (line.split('=')[1] ?? '')
        .split('|')
        .map((member) => member.trim())
        .filter((member) => member !== '');
      types.set(name, { kind: 'union', fields: [], members });
      continue;
    }
    const open = sdl.indexOf('{', after);
    const nextHead = sdl
      .slice(after)
      .search(/\n(?:type|interface|union|input|enum|scalar|directive|schema|extend)\b/);
    if (open === -1 || (nextHead !== -1 && open > after + nextHead)) continue;
    const { inner, next } = balanced(sdl, open, '{', '}');
    head.lastIndex = next;
    if (kind === 'input' || kind === 'enum') continue;
    const known = types.get(name);
    const fields = fieldsOfBody(inner);
    types.set(name, {
      kind: kind === 'interface' ? 'interface' : 'type',
      fields: [...(known?.fields ?? []), ...fields],
      members: [],
    });
  }
  const roots = {
    query: schema.queryType ?? (types.has('Query') ? 'Query' : undefined),
    mutation: schema.mutationType ?? (types.has('Mutation') ? 'Mutation' : undefined),
    subscription:
      schema.subscriptionType ?? (types.has('Subscription') ? 'Subscription' : undefined),
  };
  return { types, roots };
}

/** `[CartItem!]!` → `CartItem`. */
export function namedType(type: string): string {
  return type.replace(/[[\]!]/g, '');
}

type Level = { type: string | undefined; tokens: string[] };

/**
 * For the tokens before a `{`: `undefined` when they end in an inline fragment without a type condition (`... {`),
 * the type of `... on Type {`, and `null` when they end in a field.
 */
function inlineFragment(tokens: readonly string[]): string | undefined | null {
  const spread = tokens.lastIndexOf('...');
  if (spread === -1) return null;
  const after: string[] = [];
  for (let at = spread + 1; at < tokens.length; at++) {
    if (tokens[at] === '@') at++;
    else after.push(tokens[at] ?? '');
  }
  if (after.length === 0) return undefined;
  return after.length === 2 && after[0] === 'on' ? (after[1] ?? null) : null;
}

/** Where the cursor stands: the type whose fields fit there, or the top level of the document. */
function context(
  index: GraphqlIndex,
  text: string,
  cursor: number,
): { level: Level | undefined; previous: string | undefined; inParens: boolean } {
  const stack: Level[] = [];
  let top: string[] = [];
  let parens = 0;
  let index_ = 0;
  const tokens = (): string[] => stack.at(-1)?.tokens ?? top;
  while (index_ < cursor) {
    const char = text[index_] ?? '';
    if (char === '#') {
      const end = text.indexOf('\n', index_);
      index_ = end === -1 ? cursor : end;
      continue;
    }
    if (char === '"') {
      const block = text.startsWith('"""', index_);
      const end = block
        ? text.indexOf('"""', index_ + 3)
        : text.slice(index_ + 1).search(/(?<!\\)"/) + index_ + 1;
      index_ = block ? (end === -1 ? cursor : end + 3) : end <= index_ ? cursor : end + 1;
      continue;
    }
    if (char === '(') parens++;
    else if (char === ')') parens = Math.max(0, parens - 1);
    else if (parens > 0) {
      // Arguments and variable definitions say nothing about the selection.
    } else if (char === '{') {
      const recent = tokens();
      let type: string | undefined;
      if (stack.length === 0) {
        const fragmentOn = recent.indexOf('on');
        if (recent.includes('fragment') && fragmentOn !== -1) type = recent[fragmentOn + 1];
        else if (recent.includes('mutation')) type = index.roots.mutation;
        else if (recent.includes('subscription')) type = index.roots.subscription;
        else type = index.roots.query;
      } else if (inlineFragment(recent) !== null) {
        type = inlineFragment(recent) ?? stack.at(-1)?.type;
      } else {
        const parent = stack.at(-1)?.type;
        const field = [...recent]
          .reverse()
          .find((token, at, all) => /^[_A-Za-z]/.test(token) && all[at + 1] !== '@');
        const found =
          parent === undefined
            ? undefined
            : index.types.get(parent)?.fields.find((item) => item.name === field);
        type = found === undefined ? undefined : namedType(found.type);
      }
      stack.push({ type, tokens: [] });
      if (stack.length === 1) top = [];
    } else if (char === '}') {
      stack.pop();
      if (stack.length === 0) top = [];
      else tokens().push('}');
    } else if (char === '.' && text.startsWith('...', index_)) {
      tokens().push('...');
      index_ += 3;
      continue;
    } else if (char === '@' || char === ':') {
      tokens().push(char);
    } else if (/[_A-Za-z]/.test(char)) {
      let end = index_;
      while (end < cursor && NAME.test(text[end] ?? '')) end++;
      if (end < cursor) tokens().push(text.slice(index_, end));
      index_ = end;
      continue;
    }
    index_++;
  }
  const recent = tokens();
  return { level: stack.at(-1), previous: recent.at(-1), inParens: parens > 0 };
}

function fieldDetail(field: GraphqlField): string {
  return `${field.args}: ${field.type}`;
}

/** The suggestions at `cursor` in `text`, or `null` when nothing from the schema fits there. */
export function graphqlCompletions(
  index: GraphqlIndex,
  text: string,
  cursor: number,
): GraphqlCompletion | null {
  let from = cursor;
  while (from > 0 && NAME.test(text[from - 1] ?? '')) from--;
  const typed = text.slice(from, cursor).toLowerCase();
  const before = text.slice(0, from).trimEnd();
  if (before.endsWith('@') || before.endsWith('$')) return null;
  const { level, previous, inParens } = context(index, text, from);
  if (inParens) return null;
  const fits = (label: string) => label.toLowerCase().startsWith(typed);
  let items: GraphqlSuggestion[];
  if (previous === 'on') {
    items = [...index.types.entries()]
      .filter(([name]) => fits(name))
      .map(([name, type]) => ({ label: name, detail: type.kind }));
  } else if (level === undefined) {
    items = KEYWORDS.filter(fits).map((keyword) => ({ label: keyword, detail: 'keyword' }));
  } else {
    const type = level.type === undefined ? undefined : index.types.get(level.type);
    if (type === undefined) return null;
    items = [
      ...type.fields
        .filter((field) => fits(field.name))
        .map((field) => ({ label: field.name, detail: fieldDetail(field) })),
      ...type.members
        .filter((member) => fits(`... on ${member}`) || fits(member))
        .map((member) => ({ label: `... on ${member}`, detail: 'union member' })),
      ...(fits('__typename') ? [{ label: '__typename', detail: ': String!' }] : []),
    ];
  }
  return items.length === 0 ? null : { from, to: cursor, items };
}
