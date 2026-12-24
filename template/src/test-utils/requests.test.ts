import { http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import { httpClient } from '@services/http/client';

import { server } from './msw/server';
import { settleRequests } from './requests';

describe('settleRequests', () => {
  test('waits for the answers that a test left behind', async () => {
    const answers: number[] = [];
    const ask = async (path: string) => {
      const { status } = await httpClient.get(path);
      answers.push(status);
    };
    void ask('/products');
    void ask('/products/1');

    await settleRequests();

    expect(answers).toEqual([200, 200]);
  });

  test('accepts a request that fails', async () => {
    server.use(http.get(`${ENV.API_BASE_URL}/products`, () => HttpResponse.error()));
    const failed = jest.fn();
    httpClient.get('/products').catch(failed);

    await settleRequests();

    expect(failed).toHaveBeenCalledTimes(1);
  });

  test('gives up on a request that takes too long', async () => {
    const { promise: held, resolve: answer } = Promise.withResolvers<Response>();
    server.use(http.get(`${ENV.API_BASE_URL}/products`, () => held));
    const succeeded = jest.fn();
    const request = httpClient.get('/products').then(succeeded);

    await settleRequests(50);

    expect(succeeded).not.toHaveBeenCalled();
    answer(HttpResponse.json({}));
    await request;
  });
});
