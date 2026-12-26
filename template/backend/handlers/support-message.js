// POST /support/messages: checks the message like the real server, and keeps nothing.
// A crud endpoint cannot do it: a collection has no limit for the length of a text, and the status
// for wrong fields (`invalidStatus`) counts for the whole backend.
const TOPICS = ['account', 'bug', 'idea', 'other'];
const MAX_LENGTH = 2000;

export default async function (ctx) {
  const { topic, message } = ctx.req.body ?? {};
  const text = typeof message === 'string' ? message.trim() : '';
  const errors = [];
  if (!TOPICS.includes(topic)) {
    errors.push({ path: 'topic', message: `must be one of ${TOPICS.join(', ')}` });
  }
  if (text === '' || text.length > MAX_LENGTH || text.includes('\0')) {
    errors.push({ path: 'message', message: `must have 1 to ${MAX_LENGTH} characters` });
  }
  return errors.length > 0
    ? { status: 422, body: { message: 'Validation failed', errors } }
    : { status: 200, body: { success: true } };
}
