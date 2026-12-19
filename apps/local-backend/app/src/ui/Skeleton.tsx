import './skeleton.css';

export type SkeletonProps = Readonly<{
  /** What is being read, for assistive technology (for example "Reading the routes"). */
  label: string;
  /** `list` is rows with a chip, `table` is columns of cells, `settings` is a name on the left and a control on the right, `text` is a few lines. */
  variant?: 'list' | 'table' | 'settings' | 'text';
  rows?: number;
}>;

/** A placeholder shaped like the screen it stands in for (X4). Show it only while there is no cached data. */
export function Skeleton({ label, variant = 'text', rows }: SkeletonProps) {
  const count = rows ?? (variant === 'text' ? 3 : 6);
  return (
    <div className="md-skeleton" data-variant={variant} role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <div className="md-skel-row" key={index}>
          <i className="md-skel-chip" />
          <i className="md-skel-bar" />
          {variant === 'table' || variant === 'settings' ? <i className="md-skel-cell" /> : null}
        </div>
      ))}
    </div>
  );
}
