/** Keys omit the --md- CSS prefix; values use the same CSS syntax. */
export interface StudioTokens {
  readonly raised: string;
  readonly sel: string;
  readonly 'on-sel': string;
  readonly sidebar: string;
  readonly track: string;
  readonly 'type-large-title-size': string;
  readonly 'type-headline-size': string;
  readonly bg: string;
  readonly panel: string;
  readonly inset: string;
  readonly line: string;
  readonly border: string;
  readonly ink: string;
  readonly sub: string;
  readonly accent: string;
  readonly wash: string;
  readonly green: string;
  readonly amber: string;
  readonly red: string;
  readonly shadow: string;
  readonly 'on-accent': string;
  readonly 'method-get': string;
  readonly 'method-post': string;
  readonly 'method-put': string;
  readonly 'method-patch': string;
  readonly 'method-delete': string;
  readonly 'method-other': string;
  readonly font: string;
  readonly mono: string;
  readonly 'separator-width': string;
  readonly separator: string;
  readonly 'focus-ring': string;
  readonly 'focus-offset': string;
  readonly 'radius-0': string;
  readonly 'radius-2': string;
  readonly 'radius-3': string;
  readonly 'radius-4': string;
  readonly 'radius-5': string;
  readonly 'radius-6': string;
  readonly 'radius-round': string;
  readonly 'space-0': string;
  readonly 'space-1': string;
  readonly 'space-2': string;
  readonly 'space-3': string;
  readonly 'space-4': string;
  readonly 'space-5': string;
  readonly 'space-6': string;
  readonly 'space-7': string;
  readonly 'space-8': string;
  readonly 'space-9': string;
  readonly 'space-10': string;
  readonly 'space-12': string;
  readonly 'space-14': string;
  readonly 'space-15': string;
  readonly 'space-16': string;
  readonly 'space-18': string;
  readonly 'space-20': string;
  readonly 'space-24': string;
  readonly 'type-title-size': string;
  readonly 'type-title-line-height': string;
  readonly 'type-title-weight': string;
  readonly 'type-body-size': string;
  readonly 'type-body-line-height': string;
  readonly 'type-body-weight': string;
  readonly 'type-small-size': string;
  readonly 'type-small-line-height': string;
  readonly 'type-small-weight': string;
  readonly 'type-label-size': string;
  readonly 'type-label-line-height': string;
  readonly 'type-label-weight': string;
  readonly 'type-title-tracking': string;
  readonly 'type-code-size': string;
  readonly 'type-code-line-height': string;
  readonly 'type-code-weight': string;
  readonly 'type-tag-line-height': string;
  readonly 'type-inspector-line-height': string;
  readonly 'weight-400': string;
  readonly 'weight-450': string;
  readonly 'weight-550': string;
  readonly 'weight-600': string;
  readonly 'weight-620': string;
  readonly 'weight-650': string;
  readonly 'weight-700': string;
}

export const lightTokens = {
  bg: '#f2f5f8',
  panel: '#f9fbfc',
  inset: '#edf1f5',
  line: '#d8e0e8',
  border: '#8593a3',
  ink: '#1b2733',
  sub: '#526070',
  accent: '#2d5f8e',
  wash: '#e2ebf4',
  green: '#2b7049',
  amber: '#8a5e0b',
  red: '#b03a2e',
  shadow: '0 4px 14px rgba(27, 39, 51, 0.12)',
  'on-accent': '#ffffff',
  'method-get': '#526070',
  'method-post': '#526070',
  'method-put': '#526070',
  'method-patch': '#526070',
  'method-delete': '#b03a2e',
  'method-other': '#526070',
  font: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif",
  mono: "ui-monospace, 'SF Mono', Menlo, monospace",
  'separator-width': '1px',
  separator: '1px solid var(--md-line)',
  'focus-ring': '2px solid var(--md-accent)',
  'focus-offset': '-2px',
  'radius-0': '0px',
  'radius-2': '2px',
  'radius-3': '3px',
  'radius-4': '4px',
  'radius-5': '5px',
  'radius-6': '6px',
  'radius-round': '50%',
  'space-0': '0px',
  'space-1': '1px',
  'space-2': '2px',
  'space-3': '3px',
  'space-4': '4px',
  'space-5': '5px',
  'space-6': '6px',
  'space-7': '7px',
  'space-8': '8px',
  'space-9': '9px',
  'space-10': '10px',
  'space-12': '12px',
  'space-14': '14px',
  'space-15': '15px',
  'space-16': '16px',
  'space-18': '18px',
  'space-20': '20px',
  'space-24': '24px',
  'type-title-size': '17px',
  'type-title-line-height': '1.45',
  'type-title-weight': '700',
  'type-body-size': '13px',
  'type-body-line-height': '1.45',
  'type-body-weight': '400',
  'type-small-size': '12px',
  'type-small-line-height': '1.45',
  'type-small-weight': '400',
  'type-label-size': '11px',
  'type-label-line-height': '1.45',
  'type-label-weight': '400',
  'type-title-tracking': '-0.45px',
  'type-code-size': '12px',
  'type-code-line-height': '1.65',
  'type-code-weight': '400',
  'type-tag-line-height': '1.5',
  'type-inspector-line-height': '1.6',
  'weight-400': '400',
  'weight-450': '450',
  'weight-550': '550',
  'weight-600': '600',
  'weight-620': '620',
  'weight-650': '650',
  'weight-700': '700',
  raised: '#ffffff',
  sel: '#2d5f8e',
  track: 'color-mix(in srgb, var(--md-ink) 9%, transparent)',
  'on-sel': '#ffffff',
  'type-large-title-size': '26px',
  'type-headline-size': '14px',
  sidebar: 'rgba(232, 238, 245, 0.72)',
} as const satisfies StudioTokens;

export const darkTokens = {
  bg: '#151b22',
  panel: '#1b232c',
  inset: '#18202a',
  line: '#2f3a46',
  border: '#6a7888',
  ink: '#e2e8ee',
  sub: '#9caab8',
  accent: '#8eb8e2',
  wash: '#23344a',
  green: '#7fcb9c',
  amber: '#e3b866',
  red: '#f0948a',
  shadow: '0 4px 14px rgba(0, 0, 0, 0.4)',
  'on-accent': '#12202e',
  'method-get': '#9caab8',
  'method-post': '#9caab8',
  'method-put': '#9caab8',
  'method-patch': '#9caab8',
  'method-delete': '#f0948a',
  'method-other': '#9caab8',
  font: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif",
  mono: "ui-monospace, 'SF Mono', Menlo, monospace",
  'separator-width': '1px',
  separator: '1px solid var(--md-line)',
  'focus-ring': '2px solid var(--md-accent)',
  'focus-offset': '-2px',
  'radius-0': '0px',
  'radius-2': '2px',
  'radius-3': '3px',
  'radius-4': '4px',
  'radius-5': '5px',
  'radius-6': '6px',
  'radius-round': '50%',
  'space-0': '0px',
  'space-1': '1px',
  'space-2': '2px',
  'space-3': '3px',
  'space-4': '4px',
  'space-5': '5px',
  'space-6': '6px',
  'space-7': '7px',
  'space-8': '8px',
  'space-9': '9px',
  'space-10': '10px',
  'space-12': '12px',
  'space-14': '14px',
  'space-15': '15px',
  'space-16': '16px',
  'space-18': '18px',
  'space-20': '20px',
  'space-24': '24px',
  'type-title-size': '17px',
  'type-title-line-height': '1.45',
  'type-title-weight': '700',
  'type-body-size': '13px',
  'type-body-line-height': '1.45',
  'type-body-weight': '400',
  'type-small-size': '12px',
  'type-small-line-height': '1.45',
  'type-small-weight': '400',
  'type-label-size': '11px',
  'type-label-line-height': '1.45',
  'type-label-weight': '400',
  'type-title-tracking': '-0.45px',
  'type-code-size': '12px',
  'type-code-line-height': '1.65',
  'type-code-weight': '400',
  'type-tag-line-height': '1.5',
  'type-inspector-line-height': '1.6',
  'weight-400': '400',
  'weight-450': '450',
  'weight-550': '550',
  'weight-600': '600',
  'weight-620': '620',
  'weight-650': '650',
  'weight-700': '700',
  raised: '#222c37',
  sel: '#2f5f8e',
  track: 'color-mix(in srgb, var(--md-ink) 9%, transparent)',
  'on-sel': '#ffffff',
  'type-large-title-size': '26px',
  'type-headline-size': '14px',
  sidebar: 'rgba(28, 40, 56, 0.62)',
} as const satisfies StudioTokens;
