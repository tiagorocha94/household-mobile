import { registerPlugin } from '@capacitor/core';

interface CashflowLockPlugin {
  /** Whether the phone has a screen lock (PIN, pattern, password or fingerprint) to ask for. */
  isAvailable(): Promise<{ available: boolean }>;
  /** Shows the phone's own prompt; resolves `success: false` when it is cancelled or fails. */
  authenticate(options: { title: string; description: string }): Promise<{ success: boolean }>;
}

export const CashflowLock = registerPlugin<CashflowLockPlugin>('CashflowLock');
