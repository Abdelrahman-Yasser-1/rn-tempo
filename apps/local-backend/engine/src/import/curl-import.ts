import { CurlError, parseCurl } from '../runner/curl.ts';
import { DefinitionError } from '../schema.ts';

import { collect, hasBearer, queryNames, type DraftRequest } from './collect.ts';
import type { ImportedApi } from './openapi.ts';

const CURL_LINE = /^\s*(\$\s+)?curl(\.exe)?(\s|$)/i;
const isComment = (line: string): boolean => /^\s*#/.test(line);

/** Whether text is one or more cURL commands: its first line that is not blank or a `#` comment starts with `curl` (or `$ curl`). */
export const isCurlText = (text: string): boolean => {
  const first = text.split(/\r?\n/).find((line) => line.trim() !== '' && !isComment(line));
  return first !== undefined && CURL_LINE.test(first);
};

/** Most commands one text may hold. */
export const MAX_CURL_COMMANDS = 500;

/**
 * Splits text into its cURL commands: each starts on a line that begins with `curl`. A line that ends with `\` goes on to
 * the next, as in a shell, so a command spread over many lines stays whole. `#` lines are comments.
 */
export function splitCurlCommands(text: string): string[] {
  const commands: string[] = [];
  let current: string[] = [];
  let continued = false;
  for (const line of text.split(/\r?\n/)) {
    if (!continued && isComment(line)) {
      if (current.length > 0) commands.push(current.join('\n'));
      current = [];
    } else if (!continued && CURL_LINE.test(line)) {
      if (current.length > 0) commands.push(current.join('\n'));
      current = [line];
    } else if (current.length > 0 && (continued || line.trim() !== '')) current.push(line);
    continued = /\\\s*$/.test(line) && !/\\\\\s*$/.test(line);
  }
  if (current.length > 0) commands.push(current.join('\n'));
  return commands;
}

/**
 * Reads cURL commands (as browsers copy them, or as API docs show them): each becomes an endpoint for its method and path.
 * A command has no answer, so each endpoint answers 200 with an empty object until you edit it.
 */
export function importCurl(text: string): ImportedApi {
  const commands = splitCurlCommands(text);
  if (commands.length === 0) throw new DefinitionError('Paste one or more commands that start with curl.');
  if (commands.length > MAX_CURL_COMMANDS) throw new DefinitionError(`That is more than ${String(MAX_CURL_COMMANDS)} cURL commands.`);
  const warnings: string[] = [];
  const drafts: DraftRequest[] = [];
  for (const [index, command] of commands.entries()) {
    const label = commands.length === 1 ? 'The command' : `Command ${String(index + 1)}`;
    try {
      const { request, warnings: found } = parseCurl(command);
      for (const warning of found) warnings.push(`${label}: ${warning}`);
      const headers = Object.fromEntries(request.headers.map((header) => [header.name, header.value]));
      drafts.push({ method: request.method, url: request.url, label: request.url.split('?')[0] ?? request.url, query: queryNames(request.url), bearer: hasBearer(headers), responses: [] });
    } catch (error) {
      if (!(error instanceof CurlError)) throw error;
      warnings.push(`${label} was skipped: ${error.message}`);
    }
  }
  if (drafts.length === 0) throw new DefinitionError(warnings[0] ?? 'No cURL command could be read.');
  return collect(drafts, { format: 'curl', title: undefined, text, warnings, noun: 'command' });
}
