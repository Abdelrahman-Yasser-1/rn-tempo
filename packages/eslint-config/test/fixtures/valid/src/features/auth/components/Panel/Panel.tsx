import { Step } from '@shared/components/Wizard';

/** A feature component; its story is optional. */
export function Panel({ index }: Readonly<{ index: number }>) {
  return <Step index={index} />;
}
