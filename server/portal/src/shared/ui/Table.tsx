import type { ReactNode } from 'react';

import styles from './ui.module.css';

type Props = { label: string; columns: readonly string[]; children: ReactNode };

/** `children` are the rows. The frame can be scrolled with the keyboard when it is too wide. */
export function Table({ label, columns, children }: Props) {
  return (
    <div className={styles['scroll']} role="region" aria-label={label} tabIndex={0}>
      <table className={styles['table']}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
