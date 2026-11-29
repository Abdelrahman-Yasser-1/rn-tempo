/** Keys omit the --md- CSS prefix; values use the same CSS syntax. */
export interface StudioTokens {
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
  readonly blue: string;
  readonly purple: string;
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
  bg: '#f8f8f5',
  panel: '#f0f1ef',
  inset: '#e8ebe9',
  line: '#d5d9d7',
  border: '#798381',
  ink: '#292e33',
  sub: '#505b61',
  accent: '#485e78',
  wash: '#dfe7ef',
  green: '#42634c',
  amber: '#715923',
  blue: '#436181',
  purple: '#715578',
  red: '#954f55',
  shadow: '0 4px 14px #20252415',
  'on-accent': '#fafaf8',
  'method-get': '#42634c',
  'method-post': '#715923',
  'method-put': '#436181',
  'method-patch': '#715578',
  'method-delete': '#954f55',
  'method-other': '#292e33',
  font: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif",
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
} as const satisfies StudioTokens;

export const darkTokens = {
  bg: '#202226',
  panel: '#26292d',
  inset: '#2f3337',
  line: '#3d4246',
  border: '#828b91',
  ink: '#e4e4e0',
  sub: '#b3b8ba',
  accent: '#adbed4',
  wash: '#343f4e',
  green: '#aac6ae',
  amber: '#d8c295',
  blue: '#a9c2db',
  purple: '#ceb7d4',
  red: '#dfafb2',
  shadow: '0 4px 16px #14141435',
  'on-accent': '#20262b',
  'method-get': '#aac6ae',
  'method-post': '#d8c295',
  'method-put': '#a9c2db',
  'method-patch': '#ceb7d4',
  'method-delete': '#dfafb2',
  'method-other': '#e4e4e0',
  font: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif",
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
} as const satisfies StudioTokens;
