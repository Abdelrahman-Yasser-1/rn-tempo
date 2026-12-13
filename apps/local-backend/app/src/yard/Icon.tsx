const paths: Record<string, string> = {
  endpoints: 'M3 3h4v4h6M7 7v6h6M2 2h2v2H2zM12 6h2v2h-2zM12 12h2v2h-2z',
  data: 'M2 4q6-4 12 0v8q-6 4-12 0zM2 4q6 4 12 0M2 8q6 4 12 0',
  file: 'M3 2h7l3 3v9H3zM9 2v4h4M5 9h6M5 11h4',
  media: 'M2 2h12v12H2zm1 10 4-5 3 3 2-2 2 2',
  user: 'M11 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M2 14q0-7 6-6 6-1 6 6',
  sliders: 'M2 5h12M5 3v4M2 11h12M10 9v4',
  play: 'm4 2 9 6-9 6z',
  history: 'M2 7a6 6 0 1 1 1 5M2 3v4h4M8 4v4l3 2',
  traffic: 'M1 8h3l2-5 3 10 2-5h4',
  inbox: 'M2 10l2-7h8l2 7v3H2zM2 9h4l1 2h2l1-2h4',
  agent: 'M3 5h10v8H3zM8 2v3M6 8h.1M10 8h.1M6 11h4M1 8v2M15 8v2',
  device: 'M4 1h8v14H4zM7 12h2',
  layers: 'm1 5 7-3 7 3-7 3zM2 8l6 3 6-3M2 11l6 3 6-3',
  share: 'M8 10V2M5 5l3-3 3 3M3 8v6h10V8',
  bell: 'M2 11h12l-2-3V6a4 4 0 0 0-8 0v2zM6 13q2 2 4 0',
  home: 'm2 7 6-5 6 5v7H9v-4H7v4H3V7',
  box: 'm2 5 6-3 6 3v7l-6 3-6-3zM2 5l6 3 6-3M8 8v7',
  gear: 'm6 2 4 0 .5 2 2 .4 1.3 2.4-1.4 1.4.4 2.2-1.8 2-2-.4-1.5 1.5-2.3-1-.5-2-2-.7-.4-2.6L4 6l.1-2zM10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  search: 'M11 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0m0 4 3 3',
  console: 'M2 3h12v10H2zm2 3 2 2-2 2m4 0h3',
  cookie: 'M14 8A6 6 0 1 1 8 2q-1 4 3 4 0 3 3 2zM5 8h.2M8 11h.2',
  lock: 'M4 7h8v7H4zM6 7V5a2 2 0 0 1 4 0v2',
  trash: 'M3 4h10M6 4V2h4v2M4 5l1 9h6l1-9',
  stop: 'M4 4h8v8H4z',
  sidebar: 'M2 3h12v10H2zM6 3v10',
  drawer: 'M2 3h12v10H2zM2 9h12',
  info: 'M14 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0M8 7v4M8 5v.2',
  code: 'm5 4-4 4 4 4m6-8 4 4-4 4M9 2 7 14',
  theme: 'M14 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0M8 2v12',
  bolt: 'M9 1 3 9h5l-1 6 6-8H8z',
};
export function Icon({ name }: Readonly<{ name: string }>) {
  return (
    <svg
      className="signal-icon"
      viewBox="0 0 16 16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name] ?? paths.file} />
    </svg>
  );
}
