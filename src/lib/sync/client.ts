// The only module that talks to the network (a test fails if any other
// source file does). It uses Capacitor's native HTTP client, which on the
// phone makes the request from Android itself, so the WebView's CORS rules do
// not apply and nothing is added to the app's dependencies.
import { CapacitorHttp } from '@capacitor/core';
import type { SyncRequest } from './protocol.ts';
import {
  classifyEnrol,
  classifyError,
  classifyInfo,
  classifyRead,
  classifySend,
  decodeBody,
  type EnrolResult,
  type InfoResult,
  type RawResponse,
  type SendResult,
} from './responses.ts';
import { READ_PREFIXES, type ReadTransport, type SyncTransport } from './transport.ts';

const CONNECT_TIMEOUT_MS = 10_000;
const READ_TIMEOUT_MS = 30_000;

/** What `request` needs: a stand-in for CapacitorHttp.request in tests. */
export type HttpRequest = (options: {
  url: string;
  method: string;
  headers: Record<string, string>;
  data?: unknown;
  connectTimeout: number;
  readTimeout: number;
}) => Promise<{ status: number; headers?: Record<string, string>; data?: unknown }>;

type Call = (
  method: 'GET' | 'POST',
  url: string,
  headers: Record<string, string>,
  data?: unknown,
) => Promise<RawResponse>;

function makeCall(request: HttpRequest): Call {
  return async (method, url, headers, data) => {
    const response = await request({
      url,
      method,
      headers: { Accept: 'application/json', ...headers },
      data,
      connectTimeout: CONNECT_TIMEOUT_MS,
      readTimeout: READ_TIMEOUT_MS,
    });
    return {
      status: response.status,
      headers: response.headers ?? {},
      body: decodeBody(response.data),
    };
  };
}

/** Makes the reader used by the household screens (goals, budget and balance). */
export function createReader(
  request: HttpRequest = (o) => CapacitorHttp.request(o),
): ReadTransport {
  const call = makeCall(request);
  return {
    async read(server, token, path) {
      // The token only ever goes to the goals, budget and balance endpoints.
      if (!READ_PREFIXES.some((prefix) => path.startsWith(prefix)) || path.includes('..')) {
        return { kind: 'refused', status: 0 };
      }
      try {
        return classifyRead(
          await call('GET', `${server}${path}`, { Authorization: `Bearer ${token}` }),
        );
      } catch (error) {
        return classifyError(error);
      }
    },
  };
}

/** Makes the transport used by the app. */
export function createTransport(
  request: HttpRequest = (o) => CapacitorHttp.request(o),
): SyncTransport {
  const call = makeCall(request);

  return {
    async enrol(server: string, code: string): Promise<EnrolResult> {
      try {
        return classifyEnrol(
          await call(
            'POST',
            `${server}/api/v1/devices/enrol`,
            { 'Content-Type': 'application/json' },
            { code },
          ),
        );
      } catch (error) {
        return classifyError(error);
      }
    },
    async info(server: string): Promise<InfoResult> {
      try {
        return classifyInfo(await call('GET', `${server}/api/v1/info`, {}));
      } catch (error) {
        return classifyError(error);
      }
    },
    async send(server: string, token: string, body: SyncRequest): Promise<SendResult> {
      try {
        return classifySend(
          await call(
            'POST',
            `${server}/api/v1/sync/cashflow`,
            { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body,
          ),
        );
      } catch (error) {
        return classifyError(error);
      }
    },
  };
}
