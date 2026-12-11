/** Night Yard tokens (amendment 64). Keys omit the --md- CSS prefix; values use the same CSS syntax. */
export interface DesignTokens {
  readonly ink: string;
  readonly panel: string;
  readonly elev: string;
  readonly elev2: string;
  readonly input: string;
  readonly line: string;
  readonly line2: string;
  readonly line3: string;
  readonly chalk: string;
  readonly dim: string;
  readonly faint: string;
  readonly ghost: string;
  readonly live: string;
  readonly machine: string;
  readonly healthy: string;
  readonly failed: string;
  readonly mock: string;
  readonly 'live-dim': string;
  readonly 'machine-dim': string;
  readonly 'healthy-dim': string;
  readonly 'failed-dim': string;
  readonly 'mock-dim': string;
  readonly 'on-live': string;
  readonly 'control-border': string;
  readonly ui: string;
  readonly mono: string;
  readonly ar: string;
  readonly 'fs-xs': string;
  readonly 'fs-sm': string;
  readonly 'fs-base': string;
  readonly 'fs-md': string;
  readonly 'fs-lg': string;
  readonly 'fs-xl': string;
  readonly 'fs-title': string;
  readonly 'lh-tight': string;
  readonly 'lh-ui': string;
  readonly 'lh-ar': string;
  readonly 'fw-regular': string;
  readonly 'fw-medium': string;
  readonly 'fw-semibold': string;
  readonly s1: string;
  readonly s2: string;
  readonly s3: string;
  readonly s4: string;
  readonly s5: string;
  readonly s6: string;
  readonly s7: string;
  readonly s8: string;
  readonly s9: string;
  readonly s10: string;
  readonly r1: string;
  readonly r2: string;
  readonly r3: string;
  readonly r4: string;
  readonly r5: string;
  readonly r6: string;
  readonly full: string;
  readonly d1: string;
  readonly d2: string;
  readonly d3: string;
  readonly ease: string;
  readonly rail: string;
  readonly sectionList: string;
  readonly row: string;
  readonly rowDense: string;
  readonly control: string;
  readonly controlSm: string;
  readonly controlLg: string;
  readonly urlBar: string;
  readonly statusBar: string;
  readonly titleBar: string;
  readonly editorFont: string;
  readonly editorLine: string;
  readonly 'shadow-popover': string;
  readonly 'shadow-modal': string;
  readonly focus: string;
}

export const darkTokens = {
  ink: '#0d0c0b',
  panel: '#131211',
  elev: '#191716',
  elev2: '#201d1b',
  input: '#0f0e0d',
  line: 'rgba(255, 246, 235, 0.075)',
  line2: 'rgba(255, 246, 235, 0.13)',
  line3: 'rgba(255, 246, 235, 0.2)',
  chalk: '#efe9e0',
  dim: '#a69e93',
  faint: '#6f6860',
  ghost: '#4a443e',
  live: '#ffb43c',
  machine: '#93a9ff',
  healthy: '#69d6a0',
  failed: '#ff7361',
  mock: '#c6a0ff',
  'live-dim': 'rgba(255, 180, 60, 0.14)',
  'machine-dim': 'rgba(147, 169, 255, 0.14)',
  'healthy-dim': 'rgba(105, 214, 160, 0.13)',
  'failed-dim': 'rgba(255, 115, 97, 0.13)',
  'mock-dim': 'rgba(198, 160, 255, 0.12)',
  'on-live': '#221703',
  'control-border': '#6f6860',
  ui: "'Inter', -apple-system, 'Segoe UI', 'Cantarell', 'Ubuntu', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
  ar: "'Noto Sans Arabic', 'Inter', sans-serif",
  'fs-xs': '11px',
  'fs-sm': '12px',
  'fs-base': '12.5px',
  'fs-md': '13px',
  'fs-lg': '13.5px',
  'fs-xl': '15px',
  'fs-title': '17px',
  'lh-tight': '1.25',
  'lh-ui': '1.45',
  'lh-ar': '1.7',
  'fw-regular': '400',
  'fw-medium': '500',
  'fw-semibold': '600',
  s1: '2px',
  s2: '4px',
  s3: '6px',
  s4: '8px',
  s5: '10px',
  s6: '12px',
  s7: '14px',
  s8: '18px',
  s9: '22px',
  s10: '28px',
  r1: '4px',
  r2: '6px',
  r3: '7px',
  r4: '8px',
  r5: '10px',
  r6: '14px',
  full: '999px',
  d1: '90ms',
  d2: '140ms',
  d3: '200ms',
  ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  rail: '64px',
  sectionList: '172px',
  row: '30px',
  rowDense: '26px',
  control: '28px',
  controlSm: '23px',
  controlLg: '34px',
  urlBar: '32px',
  statusBar: '26px',
  titleBar: '46px',
  editorFont: '11.5px',
  editorLine: '19px',
  'shadow-popover': '0 1px 0 rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0, 0, 0, 0.35)',
  'shadow-modal': '0 18px 48px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 246, 235, 0.06)',
  focus: '0 0 0 1px var(--md-ink), 0 0 0 3px rgba(255, 180, 60, 0.45)',
} as const satisfies DesignTokens;

export const lightTokens = {
  ink: '#faf7f2',
  panel: '#ffffff',
  elev: '#f2ede6',
  elev2: '#e8e1d8',
  input: '#ffffff',
  line: 'rgba(20, 18, 15, 0.09)',
  line2: 'rgba(20, 18, 15, 0.16)',
  line3: 'rgba(20, 18, 15, 0.26)',
  chalk: '#14120f',
  dim: '#5c554c',
  faint: '#8a8279',
  ghost: '#b8b0a5',
  live: '#a05d00',
  machine: '#3f51c4',
  healthy: '#0f7a4a',
  failed: '#b32d1c',
  mock: '#6b3fbf',
  'live-dim': 'rgba(160, 93, 0, 0.1)',
  'machine-dim': 'rgba(63, 81, 196, 0.1)',
  'healthy-dim': 'rgba(15, 122, 74, 0.1)',
  'failed-dim': 'rgba(179, 45, 28, 0.1)',
  'mock-dim': 'rgba(107, 63, 191, 0.1)',
  'on-live': '#ffffff',
  'control-border': '#8a8279',
  ui: "'Inter', -apple-system, 'Segoe UI', 'Cantarell', 'Ubuntu', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
  ar: "'Noto Sans Arabic', 'Inter', sans-serif",
  'fs-xs': '11px',
  'fs-sm': '12px',
  'fs-base': '12.5px',
  'fs-md': '13px',
  'fs-lg': '13.5px',
  'fs-xl': '15px',
  'fs-title': '17px',
  'lh-tight': '1.25',
  'lh-ui': '1.45',
  'lh-ar': '1.7',
  'fw-regular': '400',
  'fw-medium': '500',
  'fw-semibold': '600',
  s1: '2px',
  s2: '4px',
  s3: '6px',
  s4: '8px',
  s5: '10px',
  s6: '12px',
  s7: '14px',
  s8: '18px',
  s9: '22px',
  s10: '28px',
  r1: '4px',
  r2: '6px',
  r3: '7px',
  r4: '8px',
  r5: '10px',
  r6: '14px',
  full: '999px',
  d1: '90ms',
  d2: '140ms',
  d3: '200ms',
  ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  rail: '64px',
  sectionList: '172px',
  row: '30px',
  rowDense: '26px',
  control: '28px',
  controlSm: '23px',
  controlLg: '34px',
  urlBar: '32px',
  statusBar: '26px',
  titleBar: '46px',
  editorFont: '11.5px',
  editorLine: '19px',
  'shadow-popover': '0 1px 0 rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0, 0, 0, 0.35)',
  'shadow-modal': '0 18px 48px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 246, 235, 0.06)',
  focus: '0 0 0 1px var(--md-ink), 0 0 0 3px rgba(255, 180, 60, 0.45)',
} as const satisfies DesignTokens;
