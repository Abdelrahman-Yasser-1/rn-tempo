const { createServer } = require('node:net');

const { candidatePorts, firstFreePort } = require('./jest.backend.port');

describe('the port of the test backend', () => {
  it('is never shared by two workers of one run', () => {
    const all = Array.from({ length: 32 }, (_, index) => candidatePorts(4711, index + 1)).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(20000);
    expect(Math.max(...all)).toBeLessThan(32768);
  });

  it('is the next one when something else listens on the first', async () => {
    const [taken, next] = candidatePorts(process.pid + 7, 99);
    const other = createServer();
    await new Promise((resolve) => other.listen(taken, '127.0.0.1', resolve));
    expect(firstFreePort([taken, next])).toBe(next);
    await new Promise((resolve) => other.close(resolve));
  });
});
