import type { ComponentProps } from 'react';

import styles from './ui.module.css';

type Look = 'primary' | 'plain' | 'danger';

export const buttonClass = (look: Look): string => `${styles['button']} ${styles[look]}`;

type Props = Omit<ComponentProps<'button'>, 'className'> & { look?: Look };

export function Button({ look = 'plain', type = 'button', ...props }: Props) {
  return <button {...props} type={type} className={buttonClass(look)} />;
}
