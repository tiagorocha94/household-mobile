import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './memory.ts';
import { keepSecret, type SecretVault } from './secret.ts';

class FakeVault implements SecretVault {
  readonly items = new Map<string, string>();
  failGet = false;
  failSet = false;
  async get(key: string) {
    if (this.failGet) throw new Error('key lost');
    return this.items.get(key) ?? null;
  }
  async set(key: string, value: string) {
    if (this.failSet) throw new Error('vault is closed');
    this.items.set(key, value);
  }
  async remove(key: string) {
    this.items.delete(key);
  }
}

const setup = () => {
  const inner = new MemoryStorage();
  const vault = new FakeVault();
  return { inner, vault, storage: keepSecret(inner, vault, ['secret']) };
};

describe('keepSecret', () => {
  it('stores a secret in the vault and leaves nothing in the database', async () => {
    const { inner, vault, storage } = setup();
    await storage.setSetting('secret', 'abc');
    expect(vault.items.get('secret')).toBe('abc');
    expect(await inner.getSetting('secret')).toBe('');
    expect(await storage.getSetting('secret')).toBe('abc');
  });

  it('leaves other settings in the database', async () => {
    const { inner, vault, storage } = setup();
    await storage.setSetting('plain', 'x');
    expect(await inner.getSetting('plain')).toBe('x');
    expect(vault.items.size).toBe(0);
    expect(await storage.getSetting('plain')).toBe('x');
  });

  it('removes the secret from the vault when it is cleared', async () => {
    const { vault, storage } = setup();
    await storage.setSetting('secret', 'abc');
    await storage.setSetting('secret', '');
    expect(vault.items.size).toBe(0);
    expect(await storage.getSetting('secret')).toBeNull();
  });

  it('moves a secret stored by an earlier version into the vault when first read', async () => {
    const { inner, vault, storage } = setup();
    await inner.setSetting('secret', 'old-token');
    expect(await storage.getSetting('secret')).toBe('old-token');
    expect(vault.items.get('secret')).toBe('old-token');
    expect(await inner.getSetting('secret')).toBe('');
    expect(await storage.getSetting('secret')).toBe('old-token');
  });

  it('keeps using the database copy when the vault cannot take it', async () => {
    const { inner, vault, storage } = setup();
    await inner.setSetting('secret', 'old-token');
    vault.failSet = true;
    expect(await storage.getSetting('secret')).toBe('old-token');
    expect(await inner.getSetting('secret')).toBe('old-token');
  });

  it('reads a secret the vault cannot give back as missing', async () => {
    const { vault, storage } = setup();
    await storage.setSetting('secret', 'abc');
    vault.failGet = true;
    expect(await storage.getSetting('secret')).toBeNull();
  });

  it('refuses a write the vault refuses, and keeps no plain copy', async () => {
    const { inner, vault, storage } = setup();
    vault.failSet = true;
    await expect(storage.setSetting('secret', 'abc')).rejects.toThrow('vault is closed');
    expect(await inner.getSetting('secret')).toBeNull();
  });

  it('passes every other method through', async () => {
    const { storage } = setup();
    const m = await storage.addMovement({
      date: '2026-03-10',
      category: 'Groceries',
      amountCents: 100,
      note: null,
    });
    expect((await storage.getMovement(m.id))?.amountCents).toBe(100);
  });
});
