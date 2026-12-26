import { http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import type { Notification } from '@features/notifications';

import { server } from './server';

const URL_BASE = `${ENV.API_BASE_URL}/notifications`;
const success = () => HttpResponse.json({ success: true });

/**
 * Answers the notification routes from `rows`, for this test only. The array is live: a test adds
 * to it to let a message arrive. `sent` lists what the app changed, such as `DELETE 3`.
 */
export function serveNotifications(rows: Notification[]) {
  const sent: string[] = [];
  const find = (id: unknown) => rows.findIndex((row) => row.id === Number(id));
  const gone = () => HttpResponse.json({ detail: 'not found' }, { status: 404 });

  server.use(
    http.get(`${URL_BASE}/unread-count`, () =>
      HttpResponse.json({ unread: rows.filter((row) => !row.read).length }),
    ),
    http.get(URL_BASE, ({ request }) => {
      const { searchParams } = new URL(request.url);
      const before = Number(searchParams.get('before') ?? Infinity);
      const limit = Number(searchParams.get('limit'));
      const left = rows.filter((row) => row.id < before).sort((a, b) => b.id - a.id);
      const notifications = left.slice(0, limit).map((row) => ({ ...row }));
      const next = left.length > limit ? (notifications.at(-1)?.id ?? null) : null;
      return HttpResponse.json({ notifications, next });
    }),
    http.post(`${URL_BASE}/read-all`, () => {
      sent.push('READ all');
      for (const row of rows) {
        row.read = true;
      }
      return success();
    }),
    http.post(`${URL_BASE}/:id/read`, ({ params }) => {
      sent.push(`READ ${String(params.id)}`);
      const row = rows[find(params.id)];
      if (row === undefined) {
        return gone();
      }
      row.read = true;
      return success();
    }),
    http.delete(`${URL_BASE}/:id`, ({ params }) => {
      sent.push(`DELETE ${String(params.id)}`);
      const index = find(params.id);
      if (index === -1) {
        return gone();
      }
      rows.splice(index, 1);
      return success();
    }),
  );

  return { rows, sent };
}

/** Makes one notification route fail, for example `refuse('delete', '/:id')`. */
export function refuse(method: 'get' | 'post' | 'put' | 'delete', path: string, status = 500) {
  server.use(http[method](`${URL_BASE}${path}`, () => HttpResponse.json({}, { status })));
}
