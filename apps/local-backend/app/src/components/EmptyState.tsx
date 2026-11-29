import { useId } from 'react';
import type { ReactNode } from 'react';

import './display.css';

export type EmptyStateAction = Readonly<{ label: string; onClick: () => void }>;
export type EmptyStateProps = Readonly<{
  icon?: ReactNode; title: string; text: string; primaryAction?: EmptyStateAction; secondaryAction?: EmptyStateAction;
}>;
export function EmptyState({ icon, title, text, primaryAction, secondaryAction }: EmptyStateProps) {
  const id = useId();
  return <section className="md-empty-state" aria-labelledby={id}>
    {icon && <span aria-hidden="true">{icon}</span>}<h3 id={id}>{title}</h3><p>{text}</p>
    <div>{primaryAction && <button className="md-empty-primary" type="button" onClick={primaryAction.onClick}>{primaryAction.label}</button>}
      {secondaryAction && <button type="button" onClick={secondaryAction.onClick}>{secondaryAction.label}</button>}</div>
  </section>;
}
