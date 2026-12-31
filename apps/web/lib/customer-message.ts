import { ApiError } from './auth/api-client';

/** MODULE 17 — the api's answer when an earlier message was cut off and may have reached the customer. */
export const mayHaveArrived = (err: unknown): boolean =>
  err instanceof ApiError && err.code === 'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED';
