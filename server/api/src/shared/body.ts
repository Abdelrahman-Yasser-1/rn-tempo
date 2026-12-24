import express, { type Request, type Response } from 'express';

const DEFAULT_LIMIT = '100kb';

/**
 * Reads the JSON body. Each endpoint calls it after it knows who is asking, so a stranger cannot make
 * the API read a large one.
 */
export function readBody(request: Request, response: Response, limit = DEFAULT_LIMIT) {
  return new Promise<void>((resolve, reject) => {
    express.json({ limit })(request, response, (error?: Error | string) => {
      if (error) {
        reject(error instanceof Error ? error : new Error(error));
      } else {
        resolve();
      }
    });
  });
}
