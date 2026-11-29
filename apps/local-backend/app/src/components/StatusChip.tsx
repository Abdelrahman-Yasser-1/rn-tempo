import type { ReactNode } from 'react';

import './display.css';

export type StatusChipProps = Readonly<{ tone: 'ok' | 'warn' | 'bad' | 'info' | 'neutral'; icon: ReactNode; text: string }>;
/** A status always includes caller-supplied words and an icon, even without colour. */
export function StatusChip({ tone, icon, text }: StatusChipProps) {
  return <span className="md-status-chip" data-tone={tone}><span aria-hidden="true">{icon}</span><span>{text}</span></span>;
}
