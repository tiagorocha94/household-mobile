// What the server's HTTP answers mean for the app. Pure: client.ts makes the
// requests and hands the status, headers and body to these functions.

/** What a request led to, for the engine and the screens. */
export type CallFailure =
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'unauthorized' }
  | { kind: 'rate-limited'; retryAfterMs: number | null }
  | { kind: 'server-error'; status: number }
  | { kind: 'refused'; status: number }
  | { kind: 'bad-answer'; detail?: string };

export type SendResult = { kind: 'ok'; body: unknown } | CallFailure;
export type InfoResult = { kind: 'ok'; body: unknown } | CallFailure;
export type ReadResult = { kind: 'ok'; body: unknown } | CallFailure;
export type EnrolResult =
  | { kind: 'ok'; token: string; username: string; deviceName: string }
  | { kind: 'invalid-code' }
  | CallFailure;

/** What the HTTP layer returns: the status, the headers and the decoded body. */
export interface RawResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

function header(headers: Record<string, string>, name: string): string | undefined {
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted) return value;
  }
  return undefined;
}

/** Retry-After as milliseconds, when it is a number of seconds. */
export function retryAfterMs(headers: Record<string, string>): number | null {
  const value = header(headers, 'retry-after');
  if (value === undefined || !/^\d+$/.test(value.trim())) return null;
  return Number(value.trim()) * 1000;
}

/** The failures every call shares, or null when the status is not one of them. */
function commonFailure(r: RawResponse): CallFailure | null {
  if (r.status === 401) return { kind: 'unauthorized' };
  if (r.status === 429) return { kind: 'rate-limited', retryAfterMs: retryAfterMs(r.headers) };
  if (r.status >= 500) return { kind: 'server-error', status: r.status };
  if (r.status < 200 || r.status >= 300) return { kind: 'refused', status: r.status };
  return null;
}

/** The answer to a sync request. 400 is `refused`: the request itself was wrong. */
export function classifySend(r: RawResponse): SendResult {
  return commonFailure(r) ?? { kind: 'ok', body: r.body };
}

/** The answer to a read. A 404 is `refused` like any other answer that is not a success. */
export function classifyRead(r: RawResponse): ReadResult {
  return commonFailure(r) ?? { kind: 'ok', body: r.body };
}

export function classifyInfo(r: RawResponse): InfoResult {
  return commonFailure(r) ?? { kind: 'ok', body: r.body };
}

/** The answer to an enrolment. A 401 here means the code is wrong, expired or used. */
export function classifyEnrol(r: RawResponse): EnrolResult {
  if (r.status === 401) return { kind: 'invalid-code' };
  const failure = commonFailure(r);
  if (failure) return failure;
  const b = r.body;
  if (
    typeof b === 'object' &&
    b !== null &&
    typeof (b as Record<string, unknown>).token === 'string' &&
    typeof (b as Record<string, unknown>).username === 'string' &&
    typeof (b as Record<string, unknown>).deviceName === 'string' &&
    (b as Record<string, string>).token !== ''
  ) {
    const { token, username, deviceName } = b as Record<string, string>;
    return { kind: 'ok', token, username, deviceName };
  }
  return { kind: 'bad-answer' };
}

/** Maps an error thrown by the HTTP layer to a failure. */
export function classifyError(error: unknown): CallFailure {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /time.?out|timed out/i.test(text) ? { kind: 'timeout' } : { kind: 'network' };
}

/** Decodes a response body: JSON text becomes a value, anything else stays as it is. */
export function decodeBody(data: unknown): unknown {
  if (typeof data !== 'string') return data;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
}
