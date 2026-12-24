/** What somebody else does at the same time, in another browser. */
export async function send(method: 'POST' | 'PUT' | 'PATCH', path: string, body: object) {
  const reply = await fetch(`/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!reply.ok) {
    throw new Error(`${path} answered ${reply.status}`);
  }
}
