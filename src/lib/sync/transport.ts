import type { SyncRequest } from './protocol.ts';
import type { EnrolResult, InfoResult, ReadResult, SendResult } from './responses.ts';

/**
 * The three calls the app makes to the server. The only implementation that
 * touches the network is client.ts; the engine and the tests use this
 * interface.
 */
export interface SyncTransport {
  /** Exchanges the code from `household-app device add` for a device token. */
  enrol(server: string, code: string): Promise<EnrolResult>;
  /** Asks which sync protocol version the server speaks. */
  info(server: string): Promise<InfoResult>;
  /** Sends a batch of operations with the device token. */
  send(server: string, token: string, request: SyncRequest): Promise<SendResult>;
}

/**
 * Where the app may read from: the goals endpoints, the month's budget by group, the owner's own
 * account balance, and the savings, investments, credits and insurance policies, nothing else
 * (household-webapp's ADR 012, 015, 019, 022 and 024).
 */
export const READ_PREFIXES = [
  '/api/v1/goals/',
  '/api/v1/cashflow/budget/',
  '/api/v1/cashflow/balance/',
  '/api/v1/savings/',
  '/api/v1/investments/',
  '/api/v1/credits',
  '/api/v1/insurance',
] as const;

/**
 * The one read the app makes: a GET of a household endpoint with the device token. The path must
 * start with one of {@link READ_PREFIXES}; anything else is refused without a request, so the
 * token is never sent to another endpoint by mistake.
 */
export interface ReadTransport {
  read(server: string, token: string, path: string): Promise<ReadResult>;
}
