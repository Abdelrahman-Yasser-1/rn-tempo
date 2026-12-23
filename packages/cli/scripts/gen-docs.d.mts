import type { CommandDef } from 'citty';

export const START: string;
export const END: string;
export function escapeCell(text: string): string;
export function renderCommand(command: CommandDef): string;
export function renderIndex(commands: readonly CommandDef[]): string;
export function replaceBlock(text: string, block: string, page: string): string;
export function syncPages(options: { commands: readonly CommandDef[]; docsDir: string; check?: boolean }): string[];
