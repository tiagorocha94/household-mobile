import { describe, expect, it } from 'vitest';
import { clearPerson, loadPerson, PERSON_KEY, savePerson } from './session.ts';
import { MemoryStorage } from './storage/memory.ts';
import { saveSyncConfig } from './sync/config.ts';

const enrol = (s: MemoryStorage) => saveSyncConfig(s, { server: 'https://pc.ts.net', token: 't' });

describe('the person', () => {
  it('has no name until the phone is enrolled', async () => {
    expect(await loadPerson(new MemoryStorage())).toBeNull();
  });

  it('saves a trimmed, lowercased name and loads it back while enrolled', async () => {
    const s = new MemoryStorage();
    await enrol(s);
    expect(await savePerson(s, '  Alice ')).toEqual({ ok: true, name: 'alice' });
    expect(await s.getSetting(PERSON_KEY)).toBe('alice');
    expect(await loadPerson(s)).toBe('alice');
  });

  it('refuses an invalid name and stores nothing', async () => {
    const s = new MemoryStorage();
    await enrol(s);
    expect(await savePerson(s, '')).toEqual({ ok: false, error: 'empty' });
    expect(await savePerson(s, '1bob')).toEqual({ ok: false, error: 'invalid' });
    expect(await loadPerson(s)).toBeNull();
  });

  it('removes a name typed by an older version, which has no enrolment', async () => {
    const s = new MemoryStorage();
    await s.setSetting(PERSON_KEY, 'alice');
    expect(await loadPerson(s)).toBeNull();
    expect(await s.getSetting(PERSON_KEY)).toBe('');
  });

  it('removes a stored value that is not a valid name', async () => {
    const s = new MemoryStorage();
    await enrol(s);
    await s.setSetting(PERSON_KEY, 'Not Valid');
    expect(await loadPerson(s)).toBeNull();
    expect(await s.getSetting(PERSON_KEY)).toBe('');
  });

  it('forgets the name when asked', async () => {
    const s = new MemoryStorage();
    await enrol(s);
    await savePerson(s, 'alice');
    await clearPerson(s);
    expect(await loadPerson(s)).toBeNull();
  });
});
