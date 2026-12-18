import type { TourStep } from './tours';

const GUIDE: TourStep = { target: '[aria-label="Help for this screen"]', title: 'Guide', text: 'Help for this screen opens its guide page beside it. A tour can be taken again from there.' };

export const TOUR_STEPS: Readonly<Record<string, readonly TourStep[]>> = {
  mocks: [
    { target: '[role="listbox"][aria-label="Routes"]', title: 'Routes', text: 'Every route with its hits and last status. ↑ and ↓ pick one; Shift+F10 sends, copies or deletes it.' },
    { target: '[role="tablist"][aria-label="Route views"]', title: 'Route views', text: 'Request, Responses, Try it and, on a fixed response, Checks against the linked OpenAPI file for the selected route.' },
    { target: 'table[aria-label="Headers"]', title: 'Request', text: 'The headers, params and body this route expects. Mark a header Required, then Save.' },
    GUIDE,
  ],
  runner: [
    { target: '[aria-label="Collections"]', title: 'Collections', text: 'Saved requests, one file each in your project, so they go into git with it.' },
    { target: '[aria-label="URL"]', title: 'URL', text: 'Type a URL or paste a curl command. ⌘↵ sends it (Ctrl+Enter on Windows and Linux).' },
    { target: '[aria-label="Request parts"]', title: 'Request parts', text: 'Params, headers, body, auth, tests and settings for this request.' },
    { target: '[aria-label="Response"]', title: 'Response', text: 'Status, time and body. Save a response as a scenario so the mock sends it back.' },
  ],
  traffic: [
    { target: 'table[aria-label="Requests"]', title: 'Traffic', text: 'Every request your app made, newest first, with its status, how long it took and who served it.' },
    { target: 'table[aria-label="Requests"] tbody tr', title: 'One request', text: 'Pick a row to see the request and the response in full, then replay it or save the response as a scenario.' },
    GUIDE,
  ],
  devices: [
    { target: 'section[aria-labelledby="signal-devices"]', title: 'Devices', text: 'Simulators, emulators and USB devices on this computer, each with whether it trusts HTTPS.' },
    { target: 'ul[aria-label="Devices"] li', title: 'HTTPS trust', text: 'Not installed means HTTPS calls from that device fail. Connect shows the fix for each one.' },
    { target: '[aria-label^="Connect "]', title: 'Connect', text: 'Addresses, a code snippet and the QR a phone on the same Wi-Fi scans to reach your backend.' },
  ],
  agents: [
    { target: '[aria-label="Connect an agent"]', title: 'Connect an agent', text: 'Copy the setup for Claude, Codex or Cursor. The agent then reads and changes this backend over MCP.' },
    { target: '[aria-label="Agent access"]', title: 'Access', text: 'Choose what agents may do, from read only to full edits, and turn single tools off.' },
    { target: '[aria-label="Agent activity"]', title: 'Activity', text: 'Every batch of changes an agent made, each one click to undo.' },
  ],
};
