/** "Connect your app" (T17.F3): a short, copyable snippet per framework for the backend's address on one client. */

import { shellQuote } from './shell';

export type Framework =
  | 'web-vite'
  | 'web-next'
  | 'web-fetch'
  | 'react-native'
  | 'flutter'
  | 'swift'
  | 'kotlin'
  | 'node'
  | 'curl';
export type ClientTarget = 'mac' | 'ios-simulator' | 'android-emulator' | 'phone';

export const FRAMEWORKS: { id: Framework; label: string; target: ClientTarget }[] = [
  { id: 'web-vite', label: 'Web (Vite)', target: 'mac' },
  { id: 'web-next', label: 'Web (Next.js)', target: 'mac' },
  { id: 'web-fetch', label: 'Web (fetch)', target: 'mac' },
  { id: 'react-native', label: 'React Native / Expo', target: 'ios-simulator' },
  { id: 'flutter', label: 'Flutter', target: 'ios-simulator' },
  { id: 'swift', label: 'Swift', target: 'ios-simulator' },
  { id: 'kotlin', label: 'Kotlin', target: 'android-emulator' },
  { id: 'node', label: 'Node', target: 'mac' },
  { id: 'curl', label: 'curl', target: 'mac' },
];

export const TARGETS: { id: ClientTarget; label: string }[] = [
  { id: 'mac', label: 'This Mac' },
  { id: 'ios-simulator', label: 'iOS Simulator' },
  { id: 'android-emulator', label: 'Android emulator' },
  { id: 'phone', label: 'Phone on Wi-Fi' },
];

/** The web frameworks run in a browser on another origin, so they need the backend's CORS setting. */
export const WEB_ORIGINS: Partial<Record<Framework, string>> = {
  'web-vite': 'http://localhost:5173',
  'web-next': 'http://localhost:3000',
};
export const isWeb = (framework: Framework): boolean => framework.startsWith('web-');

/** The host a client reaches this Mac on: the Android emulator's alias, the LAN address for a phone (`null` when unknown). */
export function targetHost(target: ClientTarget, lan: string | null): string | null {
  if (target === 'android-emulator') return '10.0.2.2';
  if (target === 'phone') return lan;
  return 'localhost';
}

export function baseUrl(
  target: ClientTarget,
  scheme: string,
  port: number,
  lan: string | null,
): string | null {
  const host = targetHost(target, lan);
  return host === null ? null : `${scheme}://${host}:${String(port)}`;
}

export interface Snippet {
  /** A file name or a short caption for each block, and its text. */
  blocks: { caption: string; code: string }[];
  notes: string[];
}

const CA = '"$(mkcert -CAROOT)/rootCA.pem"';

/** The header a backend in Key mode asks for (M2). */
export const ACCESS_KEY_HEADER = 'x-tempo-access-key';

/** Adds the access key header to the calls in a snippet, for a backend whose Public API access is Key. */
function withAccessKey(framework: Framework, snippet: Snippet, key: string): Snippet {
  const header = `'${ACCESS_KEY_HEADER}': '${key}'`;
  const change = (code: string): string => {
    switch (framework) {
      case 'flutter':
        return code.replace(/http\.get\((Uri\.parse\([^)]*\))\)/, `http.get($1, headers: {${header}})`);
      case 'swift':
        return code
          .replace(/let \(data, _\) = try await URLSession\.shared\.data\(from: (.*)\)$/m, `var request = URLRequest(url: $1)\nrequest.setValue("${key}", forHTTPHeaderField: "${ACCESS_KEY_HEADER}")\nlet (data, _) = try await URLSession.shared.data(for: request)`);
      case 'kotlin':
        return code.replace(/val body = java\.net\.URL\((.*)\)\.readText\(\)/, `val connection = java.net.URL($1).openConnection()\nconnection.setRequestProperty("${ACCESS_KEY_HEADER}", "${key}")\nval body = connection.getInputStream().bufferedReader().readText()`);
      case 'curl':
        return code.replace(/^curl /, `curl -H ${shellQuote(`${ACCESS_KEY_HEADER}: ${key}`)} `);
      default:
        return code.replace(/fetch\((`[^`]*`)\)/, `fetch($1, { headers: { ${header} } })`);
    }
  };
  return { ...snippet, blocks: snippet.blocks.map((block) => (block.code.includes('NODE_EXTRA_CA_CERTS') || block.caption.startsWith('.env') || block.caption.startsWith('Expo (.env)') ? block : { ...block, code: change(block.code) })) };
}

/**
 * The snippet for a framework and an address. `path` is an example route of the backend, such as `/products`. With
 * `accessKey` (the backend's Public API access is Key) every call sends the `x-tempo-access-key` header.
 */
export function snippetFor(
  framework: Framework,
  url: string,
  path: string,
  https: boolean,
  accessKey?: string,
): Snippet {
  const snippet = plainSnippetFor(framework, url, path, https);
  return accessKey === undefined ? snippet : withAccessKey(framework, snippet, accessKey);
}

function plainSnippetFor(
  framework: Framework,
  url: string,
  path: string,
  https: boolean,
): Snippet {
  const example = path.startsWith('/') ? path : `/${path}`;
  const androidCa =
    'On Android, an app trusts a CA you installed only if its network security config allows user certificates (for debug builds is enough).';
  switch (framework) {
    case 'web-vite':
      return {
        blocks: [
          { caption: '.env.local', code: `VITE_API_URL=${url}` },
          {
            caption: 'Usage',
            code: `const res = await fetch(\`\${import.meta.env.VITE_API_URL}${example}\`);\nconst data = await res.json();`,
          },
        ],
        notes: [],
      };
    case 'web-next':
      return {
        blocks: [
          { caption: '.env.local', code: `NEXT_PUBLIC_API_URL=${url}` },
          {
            caption: 'Usage',
            code: `const res = await fetch(\`\${process.env.NEXT_PUBLIC_API_URL}${example}\`);\nconst data = await res.json();`,
          },
        ],
        notes: [],
      };
    case 'web-fetch':
      return {
        blocks: [
          {
            caption: 'JavaScript',
            code: `const API_URL = '${url}';\n\nconst res = await fetch(\`\${API_URL}${example}\`);\nconst data = await res.json();`,
          },
        ],
        notes: [],
      };
    case 'react-native':
      return {
        blocks: [
          { caption: 'Expo (.env)', code: `EXPO_PUBLIC_API_URL=${url}` },
          {
            caption: 'React Native',
            code: `export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '${url}';\n\nconst res = await fetch(\`\${API_URL}${example}\`);\nconst data = await res.json();`,
          },
        ],
        notes: https ? [androidCa] : [],
      };
    case 'flutter':
      return {
        blocks: [
          {
            caption: 'Dart (package:http)',
            code: `const apiUrl = '${url}';\n\nfinal res = await http.get(Uri.parse('$apiUrl${example}'));\nfinal data = jsonDecode(res.body);`,
          },
        ],
        notes: https ? [androidCa] : [],
      };
    case 'swift':
      return {
        blocks: [
          {
            caption: 'Swift',
            code: `let apiURL = URL(string: "${url}")!\n\nlet (data, _) = try await URLSession.shared.data(from: apiURL.appending(path: "${example.slice(1)}"))`,
          },
        ],
        notes: https
          ? []
          : [
              'Plain HTTP needs an App Transport Security exception in Info.plist (NSAllowsLocalNetworking).',
            ],
      };
    case 'kotlin':
      return {
        blocks: [
          {
            caption: 'Kotlin',
            code: `const val API_URL = "${url}"\n\n// Off the main thread:\nval body = java.net.URL("$API_URL${example}").readText()`,
          },
        ],
        notes: https
          ? [androidCa]
          : [
              'Plain HTTP needs cleartext traffic allowed for this host in the network security config.',
            ],
      };
    case 'node':
      return {
        blocks: [
          {
            caption: 'JavaScript',
            code: `const API_URL = '${url}';\n\nconst res = await fetch(\`\${API_URL}${example}\`);\nconst data = await res.json();`,
          },
          ...(https
            ? [{ caption: 'Run with the local CA', code: `NODE_EXTRA_CA_CERTS=${CA} node app.js` }]
            : []),
        ],
        notes: [],
      };
    case 'curl':
      return {
        blocks: [
          {
            caption: 'Terminal',
            code: https ? `curl --cacert ${CA} ${shellQuote(`${url}${example}`)}` : `curl ${shellQuote(`${url}${example}`)}`,
          },
        ],
        notes: [],
      };
  }
}

/** An example route for the snippets: the first GET endpoint without a path parameter, or `/`. */
export function examplePath(endpoints: { method: string; path: string }[]): string {
  return (
    endpoints.find(
      (endpoint) =>
        endpoint.method === 'GET' && !endpoint.path.includes(':') && !endpoint.path.includes('*'),
    )?.path ?? '/'
  );
}
