// The household server's address, set when the app is built so the people using
// it never type a domain. It comes from `VITE_SYNC_SERVER` (set by CI from the
// repository variable `SYNC_SERVER`, or by hand for a local build). Without a valid one the app asks for it.
import { normalizeServerUrl } from './config.ts';

/** The configured server address in stored form, or null when there is none (or it is not a valid https address). */
export function configuredServer(
  raw: string | undefined = import.meta.env.VITE_SYNC_SERVER as string | undefined,
): string | null {
  if (!raw) return null;
  const result = normalizeServerUrl(raw);
  return result.ok ? result.url : null;
}
