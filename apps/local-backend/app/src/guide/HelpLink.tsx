import { useContext, type ReactNode } from 'react';
import { GuideContext } from './context';
export function HelpLink({ page, children }: Readonly<{ page: string; children: ReactNode }>) {
  const open = useContext(GuideContext);
  return <button type="button" className="link" onClick={() => { open(page); }}>{children}</button>;
}
