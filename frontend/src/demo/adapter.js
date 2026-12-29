import { AxiosError } from 'axios';
import { session } from '../lib/session';
import { ApiError, createBank } from './bank';

export const bank = createBank(session);

/** Answers axios requests from the in-browser bank, so the views run the same code as in production. */
export async function demoAdapter(config) {
  await new Promise((resolve) => setTimeout(resolve, 150));
  const respond = (status, data) => ({ data, status, statusText: '', headers: {}, config });
  try {
    return respond(200, bank.request({
      method: config.method,
      path: config.url,
      params: config.params,
      body: config.data ? JSON.parse(config.data) : undefined,
      token: config.headers.get('Authorization')?.replace('Bearer ', ''),
      idempotencyKey: config.headers.get('Idempotency-Key') ?? undefined,
    }));
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    throw new AxiosError(error.message, 'ERR_BAD_RESPONSE', config, null, respond(error.status, error.body));
  }
}
