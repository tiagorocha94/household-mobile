import type { MovementDetail } from '../movement-detail.ts';
import { describe, expect, it } from 'vitest';
import type { NewMovement, NewRecurring, Storage } from './types.ts';

const input = (over: Partial<NewMovement> = {}): NewMovement => ({
  date: '2026-03-10',
  category: 'dining',
  amountCents: 1250,
  note: null,
  ...over,
});

const rule = (over: Partial<NewRecurring> = {}): NewRecurring => ({
  category: 'rent',
  amountCents: 75000,
  note: null,
  frequency: 'monthly',
  startDate: '2026-11-01',
  endDate: null,
  active: true,
  auto: true,
  ...over,
});

/**
 * The behaviour every Storage must have. Run against each implementation so
 * the in-memory one used by tests and the SQLite one used on the phone agree.
 */
export function describeStorage(name: string, create: () => Promise<Storage>): void {
  describe(`${name} storage`, () => {
    describe('movements', () => {
      describe('detail', () => {
        const split = (...amounts: number[]) =>
          ({
            kind: 'investments',
            accountId: 2,
            lines: amounts.map((amountCents, i) => ({
              instrumentId: i + 1,
              amountCents,
              valueCents: null,
            })),
          }) as const;
        const investing = (over: Partial<NewMovement> = {}) =>
          input({ category: 'Investments', amountCents: 30000, ...over });

        it('keeps where the money went with the movement, and reads it back', async () => {
          const s = await create();
          const added = await s.addMovement(investing({ detail: split(20000) }));
          expect(added.detail).toEqual(split(20000));
          expect((await s.getMovement(added.id))?.detail).toEqual(split(20000));
          expect((await s.listMovements('2026-03'))[0].detail).toEqual(split(20000));
        });

        it('has no detail key for a movement that was never given one', async () => {
          const s = await create();
          const added = await s.addMovement(input());
          expect(added).not.toHaveProperty('detail');
          expect(await s.getMovement(added.id)).not.toHaveProperty('detail');
        });

        it('changes the detail with an edit and queues the movement again', async () => {
          const s = await create();
          const added = await s.addMovement(investing({ detail: split(10000) }));
          const edited = await s.updateMovement(
            added.id,
            investing({ detail: split(10000, 20000) }),
          );
          expect(edited.detail).toEqual(split(10000, 20000));
          const [op] = await s.listPendingOperations(10);
          expect(op.version).toBe(2);
          expect(op.movement?.detail).toEqual(split(10000, 20000));
        });

        it('hands the detail to the sync of a movement not sent yet', async () => {
          const s = await create();
          await s.addMovement(investing({ detail: split(30000) }));
          const [unsent] = await s.listUnsentNewMovements();
          expect(unsent.detail).toEqual(split(30000));
        });

        it('refuses a detail the movement cannot carry', async () => {
          const s = await create();
          // Another kind than the category takes, no role at all, and more than the amount.
          await expect(
            s.addMovement(
              investing({ detail: { kind: 'savings', accountId: 1, valueCents: null } }),
            ),
          ).rejects.toThrow();
          await expect(
            s.addMovement(input({ detail: { kind: 'savings', accountId: 1, valueCents: null } })),
          ).rejects.toThrow();
          await expect(s.addMovement(investing({ detail: split(20000, 20000) }))).rejects.toThrow();
          expect(await s.listMovements('2026-03')).toEqual([]);
        });
      });

      it('adds a movement and reads it back', async () => {
        const s = await create();
        const added = await s.addMovement(input({ note: 'Lunch' }));
        expect(added).toEqual({
          id: added.id,
          date: '2026-03-10',
          category: 'dining',
          amountCents: 1250,
          note: 'Lunch',
        });
        expect(await s.getMovement(added.id)).toEqual(added);
      });

      it('gives every movement its own id', async () => {
        const s = await create();
        const a = await s.addMovement(input());
        const b = await s.addMovement(input());
        expect(a.id).not.toBe(b.id);
      });

      it('keeps identical movements as separate rows', async () => {
        const s = await create();
        await s.addMovement(input());
        await s.addMovement(input());
        expect(await s.listMovements('2026-03')).toHaveLength(2);
      });

      it('trims the note and stores an empty one as null', async () => {
        const s = await create();
        expect((await s.addMovement(input({ note: '  Lunch  ' }))).note).toBe('Lunch');
        expect((await s.addMovement(input({ note: '   ' }))).note).toBeNull();
        expect((await s.addMovement(input({ note: '' }))).note).toBeNull();
      });

      it('keeps unicode and line breaks in notes', async () => {
        const s = await create();
        const note = 'café — açúcar\nsecond "line", with comma';
        const added = await s.addMovement(input({ note }));
        expect((await s.getMovement(added.id))?.note).toBe(note);
      });

      it('lists one month, newest date first and then newest id first', async () => {
        const s = await create();
        const a = await s.addMovement(input({ date: '2026-03-05' }));
        const b = await s.addMovement(input({ date: '2026-03-20' }));
        const c = await s.addMovement(input({ date: '2026-03-05' }));
        await s.addMovement(input({ date: '2026-02-28' }));
        await s.addMovement(input({ date: '2026-04-01' }));
        const ids = (await s.listMovements('2026-03')).map((m) => m.id);
        expect(ids).toEqual([b.id, c.id, a.id]);
        expect(await s.listMovements('2026-05')).toEqual([]);
      });

      it('lists a range of months, both ends included, newest first', async () => {
        const s = await create();
        await s.addMovement(input({ date: '2025-12-31' }));
        const a = await s.addMovement(input({ date: '2026-01-01' }));
        const b = await s.addMovement(input({ date: '2026-02-14' }));
        const c = await s.addMovement(input({ date: '2026-03-31' }));
        await s.addMovement(input({ date: '2026-04-01' }));
        const ids = (await s.listMovementsBetween('2026-01', '2026-03')).map((m) => m.id);
        expect(ids).toEqual([c.id, b.id, a.id]);
        expect(await s.listMovementsBetween('2026-02', '2026-02')).toEqual([b]);
        expect(await s.listMovementsBetween('2030-01', '2030-12')).toEqual([]);
      });

      it('refuses an invalid or backwards range', async () => {
        const s = await create();
        await expect(s.listMovementsBetween('2026-13', '2026-14')).rejects.toThrow();
        await expect(s.listMovementsBetween('2026-03', '2026-01')).rejects.toThrow();
        await expect(s.listMovementsBetween('2026-1', '2026-03')).rejects.toThrow();
      });

      it('updates a movement', async () => {
        const s = await create();
        const added = await s.addMovement(input());
        const updated = await s.updateMovement(
          added.id,
          input({ date: '2026-04-02', category: 'rent', amountCents: 80000, note: 'April' }),
        );
        expect(updated).toEqual({
          id: added.id,
          date: '2026-04-02',
          category: 'rent',
          amountCents: 80000,
          note: 'April',
        });
        expect(await s.getMovement(added.id)).toEqual(updated);
        expect(await s.listMovements('2026-03')).toEqual([]);
      });

      it('deletes a movement', async () => {
        const s = await create();
        const a = await s.addMovement(input());
        const b = await s.addMovement(input());
        await s.deleteMovement(a.id);
        expect(await s.getMovement(a.id)).toBeNull();
        expect((await s.listMovements('2026-03')).map((m) => m.id)).toEqual([b.id]);
      });

      it('refuses to update or delete an unknown movement', async () => {
        const s = await create();
        await expect(s.updateMovement(999, input())).rejects.toThrow(/not found/);
        await expect(s.deleteMovement(999)).rejects.toThrow(/not found/);
        expect(await s.getMovement(999)).toBeNull();
      });

      it('refuses invalid movements and stores nothing', async () => {
        const s = await create();
        await expect(s.addMovement(input({ date: '2026-02-30' }))).rejects.toThrow(/date/);
        await expect(s.addMovement(input({ date: '2026-3-1' }))).rejects.toThrow(/date/);
        await expect(s.addMovement(input({ category: '  ' }))).rejects.toThrow(/category/);
        await expect(s.addMovement(input({ amountCents: 0 }))).rejects.toThrow(/amount/);
        await expect(s.addMovement(input({ amountCents: -1 }))).rejects.toThrow(/amount/);
        await expect(s.addMovement(input({ amountCents: 1.5 }))).rejects.toThrow(/amount/);
        const ok = await s.addMovement(input());
        await expect(s.updateMovement(ok.id, input({ amountCents: 0 }))).rejects.toThrow(/amount/);
        expect(await s.getMovement(ok.id)).toEqual(ok);
        expect(await s.listMovements('2026-03')).toHaveLength(1);
      });

      it('refuses an invalid month when listing', async () => {
        const s = await create();
        await expect(s.listMovements('2026-3')).rejects.toThrow(/month/);
      });
    });

    describe('tags', () => {
      it('keeps cleaned, sorted tags with the movement, and reads them back', async () => {
        const s = await create();
        const added = await s.addMovement(input({ tags: [' Kids', 'holiday', 'KIDS'] }));
        expect(added.tags).toEqual(['holiday', 'kids']);
        expect((await s.getMovement(added.id))?.tags).toEqual(['holiday', 'kids']);
        expect((await s.listMovements('2026-03'))[0].tags).toEqual(['holiday', 'kids']);
        expect((await s.listMovementsBetween('2026-03', '2026-03'))[0].tags).toEqual([
          'holiday',
          'kids',
        ]);
      });

      it('has no tags key for a movement that has none, also when given an empty list', async () => {
        const s = await create();
        const none = await s.addMovement(input());
        const empty = await s.addMovement(input({ tags: [] }));
        for (const m of [none, empty]) {
          expect(m).not.toHaveProperty('tags');
          expect(await s.getMovement(m.id)).not.toHaveProperty('tags');
        }
      });

      it('changes and removes tags when the movement is edited', async () => {
        const s = await create();
        const m = await s.addMovement(input({ tags: ['a'] }));
        expect((await s.updateMovement(m.id, input({ tags: ['b', 'c'] }))).tags).toEqual([
          'b',
          'c',
        ]);
        const cleared = await s.updateMovement(m.id, input());
        expect(cleared).not.toHaveProperty('tags');
        expect(await s.getMovement(m.id)).not.toHaveProperty('tags');
      });

      it('refuses more than three tags and an unusable tag, storing nothing', async () => {
        const s = await create();
        await expect(s.addMovement(input({ tags: ['a', 'b', 'c', 'd'] }))).rejects.toThrow(/tags/);
        await expect(s.addMovement(input({ tags: ['a,b'] }))).rejects.toThrow(/invalid tag/);
        await expect(s.addMovement(input({ tags: ['x'.repeat(25)] }))).rejects.toThrow(/too-long/);
        expect(await s.listMovements('2026-03')).toEqual([]);
      });

      it('lists the tags used, the most recently used first, each once', async () => {
        const s = await create();
        await s.addMovement(input({ date: '2026-03-01', tags: ['holiday', 'kids'] }));
        await s.addMovement(input({ date: '2026-03-20', tags: ['house'] }));
        await s.addMovement(input({ date: '2026-03-10', tags: ['kids', 'school'] }));
        await s.addMovement(input({ date: '2026-03-25' }));
        expect(await s.listTags()).toEqual(['house', 'kids', 'school', 'holiday']);
        expect(await s.listTags(2)).toEqual(['house', 'kids']);
      });

      it('stops listing a tag that no movement has any more', async () => {
        const s = await create();
        const m = await s.addMovement(input({ tags: ['gone'] }));
        await s.updateMovement(m.id, input({ tags: ['kept'] }));
        expect(await s.listTags()).toEqual(['kept']);
        await s.deleteMovement(m.id);
        expect(await s.listTags()).toEqual([]);
      });
    });

    describe('notes', () => {
      it('lists the distinct notes of a category, newest first', async () => {
        const s = await create();
        await s.addMovement(input({ date: '2026-03-01', note: 'Weekly shop' }));
        await s.addMovement(input({ date: '2026-03-20', note: 'Market' }));
        await s.addMovement(input({ date: '2026-03-10', note: 'Weekly shop' }));
        await s.addMovement(input({ date: '2026-03-05', note: 'Corner shop' }));
        expect(await s.listNotes('dining')).toEqual(['Market', 'Weekly shop', 'Corner shop']);
      });

      it('leaves out movements without a note and other categories', async () => {
        const s = await create();
        await s.addMovement(input({ note: null }));
        await s.addMovement(input({ category: 'rent', note: 'April' }));
        expect(await s.listNotes('dining')).toEqual([]);
        expect(await s.listNotes('rent')).toEqual(['April']);
        expect(await s.listNotes('unknown')).toEqual([]);
      });

      it('follows edits and deletes, and keeps notes that differ only in case apart', async () => {
        const s = await create();
        const a = await s.addMovement(input({ date: '2026-03-01', note: 'Lidl' }));
        const b = await s.addMovement(input({ date: '2026-03-02', note: 'lidl' }));
        expect(await s.listNotes('dining')).toEqual(['lidl', 'Lidl']);
        await s.updateMovement(a.id, input({ date: '2026-03-03', note: 'Aldi' }));
        await s.deleteMovement(b.id);
        expect(await s.listNotes('dining')).toEqual(['Aldi']);
      });

      it('stops at the limit', async () => {
        const s = await create();
        for (let i = 1; i <= 5; i++) {
          await s.addMovement(input({ date: `2026-03-0${i}`, note: `Note ${i}` }));
        }
        expect(await s.listNotes('dining', 3)).toEqual(['Note 5', 'Note 4', 'Note 3']);
      });
    });

    describe('recurring movements', () => {
      it('adds one, due on its start date, and reads it back', async () => {
        const s = await create();
        const added = await s.addRecurring(rule({ note: '  Casa ', startDate: '2026-08-15' }));
        expect(added).toEqual({
          id: added.id,
          category: 'rent',
          amountCents: 75000,
          note: 'Casa',
          frequency: 'monthly',
          startDate: '2026-08-15',
          nextDue: '2026-08-15',
          endDate: null,
          active: true,
          auto: true,
        });
        expect(await s.getRecurring(added.id)).toEqual(added);
        expect(await s.getRecurring(999)).toBeNull();
      });

      it('lists the one due soonest first', async () => {
        const s = await create();
        const late = await s.addRecurring(rule({ startDate: '2026-12-01' }));
        const early = await s.addRecurring(rule({ startDate: '2026-11-15' }));
        const tie = await s.addRecurring(rule({ startDate: '2026-11-15' }));
        expect((await s.listRecurring()).map((r) => r.id)).toEqual([early.id, tie.id, late.id]);
      });

      it('refuses invalid input and stores nothing', async () => {
        const s = await create();
        await expect(s.addRecurring(rule({ startDate: '2026-02-30' }))).rejects.toThrow(/date/);
        await expect(s.addRecurring(rule({ category: ' ' }))).rejects.toThrow(/category/);
        await expect(s.addRecurring(rule({ amountCents: 0 }))).rejects.toThrow(/amount/);
        await expect(
          s.addRecurring(rule({ frequency: 'weekly' as unknown as 'monthly' })),
        ).rejects.toThrow(/frequency/);
        expect(await s.listRecurring()).toEqual([]);
      });

      it('creates what is due, dated on its own days, as ordinary movements', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-08-15', note: 'Casa' }));
        const created = await s.generateDueRecurring('2026-11-01');
        expect(created.map((m) => m.date)).toEqual(['2026-08-15', '2026-09-15', '2026-10-15']);
        for (const m of created) {
          expect(m).toMatchObject({
            category: 'rent',
            amountCents: 75000,
            note: 'Casa',
            recurringId: r.id,
          });
        }
        expect((await s.getRecurring(r.id))?.nextDue).toBe('2026-11-15');
        expect(await s.listMovements('2026-09')).toEqual([created[1]]);
        // They are queued for sync like any movement.
        const ops = await s.listPendingOperations(10);
        expect(ops.map((o) => o.movement?.date)).toEqual([
          '2026-08-15',
          '2026-09-15',
          '2026-10-15',
        ]);
        expect(ops[0]).toMatchObject({
          op: 'upsert',
          movement: { category: 'rent', amountCents: 75000, note: 'Casa' },
        });
      });

      it('lists the movements saved since an instant, oldest first, whatever they were edited to', async () => {
        const s = await create();
        const first = await s.addMovement(input({ date: '2026-11-01', amountCents: 100 }));
        await new Promise((resolve) => setTimeout(resolve, 5));
        const cut = new Date().toISOString();
        await new Promise((resolve) => setTimeout(resolve, 5));
        const second = await s.addMovement(input({ date: '2026-10-01', amountCents: 200 }));
        const third = await s.addMovement(input({ date: '2026-09-01', amountCents: 300 }));
        await s.updateMovement(first.id, input({ date: '2026-11-02', amountCents: 150 }));
        const all = await s.listSavedSince('1970-01-01T00:00:00.000Z');
        expect(all.map((x) => x.movement.id)).toEqual([first.id, second.id, third.id]);
        const recent = await s.listSavedSince(cut);
        expect(recent.map((x) => x.movement.id)).toEqual([second.id, third.id]);
        expect(recent[0].savedAt >= cut).toBe(true);
      });

      it('keeps what it knows about where the money goes, without a value now', async () => {
        const s = await create();
        const r = await s.addRecurring(
          rule({
            category: 'Savings',
            amountCents: 20000,
            detail: { kind: 'savings', accountId: 4, valueCents: 99900 },
          }),
        );
        expect(r.detail).toEqual({ kind: 'savings', accountId: 4, valueCents: null });
        expect((await s.getRecurring(r.id))?.detail).toEqual(r.detail);
        const [m] = await s.generateDueRecurring('2026-11-01');
        expect(m.detail).toEqual({ kind: 'savings', accountId: 4, valueCents: null });
        expect((await s.getMovement(m.id))?.detail).toEqual(m.detail);
        // Changing it changes what future movements start with.
        const changed = await s.updateRecurring(
          r.id,
          rule({ category: 'Savings', amountCents: 20000 }),
        );
        expect(changed.detail).toBeUndefined();
      });

      it('refuses a detail that does not belong to its category or does not fit its amount', async () => {
        const s = await create();
        const savings: MovementDetail = { kind: 'savings', accountId: 4, valueCents: null };
        await expect(s.addRecurring(rule({ category: 'rent', detail: savings }))).rejects.toThrow(
          /cannot carry/,
        );
        const split: MovementDetail = {
          kind: 'investments',
          accountId: 3,
          lines: [{ instrumentId: 7, amountCents: 30000, valueCents: null }],
        };
        await expect(
          s.addRecurring(rule({ category: 'Investments', amountCents: 20000, detail: split })),
        ).rejects.toThrow(/does not fit/);
        expect(await s.listRecurring()).toEqual([]);
      });

      it('gives a movement the detail only when it fits that movement', async () => {
        const s = await create();
        const split: MovementDetail = {
          kind: 'investments',
          accountId: 3,
          lines: [{ instrumentId: 7, amountCents: 30000, valueCents: null }],
        };
        // It asks first, so the amount is not known when the detail is kept.
        const r = await s.addRecurring(
          rule({ category: 'Investments', amountCents: null, auto: false, detail: split }),
        );
        await s.generateDueRecurring('2026-12-01');
        const [first, second] = await s.listPending();
        const small = await s.confirmPending(
          first.id,
          input({ category: 'Investments', date: '2026-11-03', amountCents: 20000 }),
        );
        expect(small.detail).toBeUndefined();
        const fits = await s.confirmPending(
          second.id,
          input({ category: 'Investments', date: '2026-12-03', amountCents: 50000 }),
        );
        expect(fits.detail).toEqual(split);
        expect(fits.recurringId).toBe(r.id);
      });

      it('creates a date once: running again, or deleting a created movement, adds nothing', async () => {
        const s = await create();
        await s.addRecurring(rule({ startDate: '2026-10-01' }));
        const first = await s.generateDueRecurring('2026-11-01');
        expect(first).toHaveLength(2);
        expect(await s.generateDueRecurring('2026-11-01')).toEqual([]);
        await s.deleteMovement(first[0].id);
        expect(await s.generateDueRecurring('2026-11-01')).toEqual([]);
        expect(await s.listMovementsBetween('2026-10', '2026-11')).toHaveLength(1);
      });

      it('creates nothing before the start date, and picks up when it arrives', async () => {
        const s = await create();
        await s.addRecurring(rule({ startDate: '2026-12-01' }));
        expect(await s.generateDueRecurring('2026-11-30')).toEqual([]);
        expect(await s.generateDueRecurring('2026-12-01')).toHaveLength(1);
      });

      it('handles several recurring movements and a yearly one', async () => {
        const s = await create();
        await s.addRecurring(rule({ startDate: '2026-11-01' }));
        await s.addRecurring(
          rule({ category: 'insurance', frequency: 'yearly', startDate: '2025-03-12' }),
        );
        const created = await s.generateDueRecurring('2026-11-01');
        expect(created.map((m) => `${m.category} ${m.date}`).sort()).toEqual([
          'insurance 2025-03-12',
          'insurance 2026-03-12',
          'rent 2026-11-01',
        ]);
      });

      it('keeps the link when a created movement is edited, and lists it with the link', async () => {
        const s = await create();
        const r = await s.addRecurring(rule());
        const [m] = await s.generateDueRecurring('2026-11-01');
        const edited = await s.updateMovement(m.id, {
          date: '2026-11-03',
          category: 'rent',
          amountCents: 76000,
          note: null,
        });
        expect(edited.recurringId).toBe(r.id);
        expect((await s.getMovement(m.id))?.recurringId).toBe(r.id);
        expect((await s.listMovements('2026-11'))[0].recurringId).toBe(r.id);
      });

      it('has no link on a movement typed by hand', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        expect(m.recurringId).toBeUndefined();
        expect((await s.getMovement(m.id))?.recurringId).toBeUndefined();
      });

      it('changes future movements only, and keeps the next date when the schedule is the same', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-10-01' }));
        const [created] = await s.generateDueRecurring('2026-10-15');
        const updated = await s.updateRecurring(
          r.id,
          rule({ startDate: '2026-10-01', amountCents: 80000 }),
        );
        expect(updated).toMatchObject({ amountCents: 80000, nextDue: '2026-11-01' });
        expect((await s.getMovement(created.id))?.amountCents).toBe(75000);
        const next = await s.generateDueRecurring('2026-11-01');
        expect(next).toMatchObject([{ date: '2026-11-01', amountCents: 80000 }]);
      });

      it('moves the next date to the first of the new schedule that is not before it', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-08-15' }));
        await s.generateDueRecurring('2026-11-01');
        // Next is 15 Nov. A new, earlier start date never recreates past dates.
        expect(
          (await s.updateRecurring(r.id, rule({ startDate: '2026-09-20' }), '2026-11-01')).nextDue,
        ).toBe('2026-11-20');
        // The 10th of November is after the last created date (15 Oct), so it is still due.
        expect(
          (await s.updateRecurring(r.id, rule({ startDate: '2026-09-10' }), '2026-11-01')).nextDue,
        ).toBe('2026-11-10');
        expect(
          (await s.updateRecurring(r.id, rule({ startDate: '2027-02-01' }), '2026-11-01')).nextDue,
        ).toBe('2027-02-01');
        expect(await s.generateDueRecurring('2026-12-31')).toEqual([]);
      });

      it('makes a later day of the same month due when this month was already created', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-10-05', auto: false }));
        await s.generateDueRecurring('2026-11-06');
        expect((await s.getRecurring(r.id))?.nextDue).toBe('2026-12-05');
        // Moved from the 5th to the 15th: 15 Nov has not happened yet, so it is not skipped.
        const updated = await s.updateRecurring(
          r.id,
          rule({ startDate: '2026-10-15', auto: false }),
          '2026-11-06',
        );
        expect(updated.nextDue).toBe('2026-11-15');
        expect(await s.generateDueRecurring('2026-11-15')).toEqual([]);
        expect((await s.listPending()).map((p) => p.dueDate)).toContain('2026-11-15');
      });

      it('refuses to update or delete an unknown one', async () => {
        const s = await create();
        await expect(s.updateRecurring(999, rule())).rejects.toThrow(/not found/);
        await expect(s.deleteRecurring(999)).rejects.toThrow(/not found/);
      });

      it('deletes it, keeps what it created and drops the link', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-10-01' }));
        const created = await s.generateDueRecurring('2026-11-01');
        await s.deleteRecurring(r.id);
        expect(await s.getRecurring(r.id)).toBeNull();
        expect(await s.listRecurring()).toEqual([]);
        expect(await s.generateDueRecurring('2027-01-01')).toEqual([]);
        for (const m of created) {
          const kept = await s.getMovement(m.id);
          expect(kept).not.toBeNull();
          expect(kept?.recurringId).toBeUndefined();
        }
      });
    });

    describe('tags of recurring movements', () => {
      it('keeps cleaned tags with the rule, changes them and clears them', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ tags: ['Kids', 'holiday'] }));
        expect(r.tags).toEqual(['holiday', 'kids']);
        expect((await s.getRecurring(r.id))?.tags).toEqual(['holiday', 'kids']);
        expect((await s.updateRecurring(r.id, rule({ tags: ['house'] }))).tags).toEqual(['house']);
        const cleared = await s.updateRecurring(r.id, rule());
        expect(cleared).not.toHaveProperty('tags');
        expect(await s.getRecurring(r.id)).not.toHaveProperty('tags');
      });

      it('refuses more than three tags and an unusable one', async () => {
        const s = await create();
        await expect(s.addRecurring(rule({ tags: ['a', 'b', 'c', 'd'] }))).rejects.toThrow(/tags/);
        await expect(s.addRecurring(rule({ tags: ['a|b'] }))).rejects.toThrow(/invalid tag/);
        expect(await s.listRecurring()).toEqual([]);
      });

      it('gives them to every movement it creates, which can then be changed on its own', async () => {
        const s = await create();
        await s.addRecurring(rule({ tags: ['house'] }));
        const [first, second] = await s.generateDueRecurring('2026-12-01');
        expect(first.tags).toEqual(['house']);
        expect(second.tags).toEqual(['house']);
        const ops = await s.listPendingOperations(10);
        expect(ops.map((o) => o.movement?.tags)).toEqual([['house'], ['house']]);

        await s.updateMovement(
          first.id,
          input({ date: first.date, category: 'rent', tags: ['x'] }),
        );
        expect((await s.getMovement(first.id))?.tags).toEqual(['x']);
        expect((await s.getMovement(second.id))?.tags).toEqual(['house']);
      });

      it('does not touch movements already created when the rule changes', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ tags: ['house'] }));
        const [m] = await s.generateDueRecurring('2026-11-01');
        await s.updateRecurring(r.id, rule({ tags: ['flat'] }));
        expect((await s.getMovement(m.id))?.tags).toEqual(['house']);
      });

      it('gives a confirmed pending movement the tags of its rule when none were said', async () => {
        const s = await create();
        await s.addRecurring(rule({ auto: false, amountCents: null, tags: ['house'] }));
        await s.generateDueRecurring('2026-11-01');
        const [p] = await s.listPending();
        const confirmed = await s.confirmPending(
          p.id,
          input({ date: p.dueDate, category: 'rent', amountCents: 75000 }),
        );
        expect(confirmed.tags).toEqual(['house']);
        const said = await s.addRecurring(rule({ category: 'rent', auto: false, tags: ['a'] }));
        await s.generateDueRecurring('2026-12-01');
        const pending = (await s.listPending()).find((x) => x.recurringId === said.id)!;
        const own = await s.confirmPending(
          pending.id,
          input({ date: pending.dueDate, category: 'rent', amountCents: 5, tags: ['b'] }),
        );
        expect(own.tags).toEqual(['b']);
      });
    });

    describe('paused, ending and ask-first recurring movements', () => {
      it('stores the new settings and refuses invalid ones', async () => {
        const s = await create();
        const r = await s.addRecurring(
          rule({ endDate: '2026-12-31', active: false, auto: false, amountCents: null }),
        );
        expect(await s.getRecurring(r.id)).toMatchObject({
          endDate: '2026-12-31',
          active: false,
          auto: false,
          amountCents: null,
        });
        // No amount is only for one that asks first.
        await expect(s.addRecurring(rule({ amountCents: null }))).rejects.toThrow(/amount/);
        await expect(s.addRecurring(rule({ auto: false, amountCents: 0 }))).rejects.toThrow(
          /amount/,
        );
        await expect(s.addRecurring(rule({ endDate: '2026-02-30' }))).rejects.toThrow(/end date/);
        await expect(s.addRecurring(rule({ endDate: '2026-10-31' }))).rejects.toThrow(/end date/);
        expect(await s.listRecurring()).toHaveLength(1);
      });

      it('creates nothing while paused, and nothing is recreated when it is turned on', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-08-01', active: false }));
        expect(await s.generateDueRecurring('2026-11-01')).toEqual([]);
        expect((await s.getRecurring(r.id))?.nextDue).toBe('2026-08-01');

        const resumed = await s.updateRecurring(
          r.id,
          rule({ startDate: '2026-08-01' }),
          '2026-11-10',
        );
        expect(resumed.nextDue).toBe('2026-12-01');
        expect(await s.generateDueRecurring('2026-11-30')).toEqual([]);
        expect(await s.generateDueRecurring('2026-12-01')).toHaveLength(1);
      });

      it('stays as it was when a paused one is edited but not turned on', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-08-01', active: false }));
        const edited = await s.updateRecurring(
          r.id,
          rule({ startDate: '2026-08-01', active: false, amountCents: 5 }),
          '2026-11-10',
        );
        expect(edited.nextDue).toBe('2026-08-01');
      });

      it('turning it on before its next date keeps that date', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-12-01', active: false }));
        const resumed = await s.updateRecurring(
          r.id,
          rule({ startDate: '2026-12-01' }),
          '2026-11-10',
        );
        expect(resumed.nextDue).toBe('2026-12-01');
      });

      it('stops at the end date', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-08-15', endDate: '2026-10-20' }));
        const created = await s.generateDueRecurring('2027-06-01');
        expect(created.map((m) => m.date)).toEqual(['2026-08-15', '2026-09-15', '2026-10-15']);
        expect((await s.getRecurring(r.id))?.nextDue).toBe('2026-11-15');
        expect(await s.generateDueRecurring('2028-01-01')).toEqual([]);
        // The last date counts: an end date on a due date still creates it.
        const last = await s.addRecurring(rule({ startDate: '2026-08-15', endDate: '2026-09-15' }));
        const more = await s.generateDueRecurring('2027-01-01');
        expect(more.filter((m) => m.recurringId === last.id).map((m) => m.date)).toEqual([
          '2026-08-15',
          '2026-09-15',
        ]);
      });

      it('makes pending movements instead of movements when it asks first', async () => {
        const s = await create();
        const r = await s.addRecurring(
          rule({ startDate: '2026-09-05', auto: false, amountCents: null, note: 'Light' }),
        );
        expect(await s.generateDueRecurring('2026-11-10')).toEqual([]);
        expect(await s.listMovementsBetween('2026-01', '2026-12')).toEqual([]);
        expect(await s.listPending()).toEqual([
          {
            id: expect.any(Number),
            recurringId: r.id,
            dueDate: '2026-09-05',
            category: 'rent',
            amountCents: null,
            note: 'Light',
          },
          {
            id: expect.any(Number),
            recurringId: r.id,
            dueDate: '2026-10-05',
            category: 'rent',
            amountCents: null,
            note: 'Light',
          },
          {
            id: expect.any(Number),
            recurringId: r.id,
            dueDate: '2026-11-05',
            category: 'rent',
            amountCents: null,
            note: 'Light',
          },
        ]);
        expect((await s.getRecurring(r.id))?.nextDue).toBe('2026-12-05');
        // Running again makes no duplicates, and nothing is queued to send.
        await s.generateDueRecurring('2026-11-10');
        expect(await s.listPending()).toHaveLength(3);
        expect(await s.countOperations()).toEqual({ pending: 0, attention: 0 });
      });

      it("lists a suggested amount and takes the recurring movement's current values", async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-11-01', auto: false }));
        await s.generateDueRecurring('2026-11-01');
        await s.updateRecurring(
          r.id,
          rule({ startDate: '2026-11-01', auto: false, amountCents: 900, note: 'New' }),
        );
        expect(await s.listPending()).toMatchObject([{ amountCents: 900, note: 'New' }]);
      });

      it('confirms a pending movement into an ordinary, linked, queued movement', async () => {
        const s = await create();
        const r = await s.addRecurring(
          rule({ startDate: '2026-11-01', auto: false, amountCents: null }),
        );
        await s.generateDueRecurring('2026-11-01');
        const [p] = await s.listPending();
        const m = await s.confirmPending(
          p.id,
          input({ category: 'rent', date: '2026-11-03', amountCents: 4130 }),
        );
        expect(m).toMatchObject({ date: '2026-11-03', amountCents: 4130, recurringId: r.id });
        expect(await s.getMovement(m.id)).toEqual(m);
        expect(await s.listPending()).toEqual([]);
        expect(await s.countOperations()).toEqual({ pending: 1, attention: 0 });
        // It is gone: confirming or skipping it again fails, and nothing is recreated.
        await expect(s.confirmPending(p.id, input())).rejects.toThrow(/not found/);
        await expect(s.skipPending(p.id)).rejects.toThrow(/not found/);
        await s.generateDueRecurring('2026-11-30');
        expect(await s.listPending()).toEqual([]);
      });

      it('refuses an invalid confirmation and keeps the pending movement', async () => {
        const s = await create();
        await s.addRecurring(rule({ startDate: '2026-11-01', auto: false }));
        await s.generateDueRecurring('2026-11-01');
        const [p] = await s.listPending();
        await expect(s.confirmPending(p.id, input({ amountCents: 0 }))).rejects.toThrow(/amount/);
        expect(await s.listPending()).toHaveLength(1);
        expect(await s.listMovements('2026-03')).toEqual([]);
      });

      it('skips one pending movement without touching the others', async () => {
        const s = await create();
        await s.addRecurring(rule({ startDate: '2026-10-01', auto: false }));
        await s.generateDueRecurring('2026-11-01');
        const [first, second] = await s.listPending();
        await s.skipPending(first.id);
        expect((await s.listPending()).map((p) => p.id)).toEqual([second.id]);
        expect(await s.listMovementsBetween('2026-01', '2026-12')).toEqual([]);
      });

      it('does not make pending movements while paused or after the end date', async () => {
        const s = await create();
        await s.addRecurring(rule({ startDate: '2026-09-01', auto: false, active: false }));
        await s.addRecurring(rule({ startDate: '2026-09-01', auto: false, endDate: '2026-09-30' }));
        await s.generateDueRecurring('2026-12-01');
        expect((await s.listPending()).map((p) => p.dueDate)).toEqual(['2026-09-01']);
      });

      it('deleting the recurring movement removes its pending ones', async () => {
        const s = await create();
        const r = await s.addRecurring(rule({ startDate: '2026-11-01', auto: false }));
        await s.generateDueRecurring('2026-11-01');
        await s.deleteRecurring(r.id);
        expect(await s.listPending()).toEqual([]);
      });
    });

    describe('settings', () => {
      it('has no value for an unset key', async () => {
        expect(await (await create()).getSetting('person')).toBeNull();
      });

      it('sets and overwrites a value', async () => {
        const s = await create();
        await s.setSetting('person', 'alice');
        expect(await s.getSetting('person')).toBe('alice');
        await s.setSetting('person', 'bob');
        expect(await s.getSetting('person')).toBe('bob');
      });

      it('keeps keys apart', async () => {
        const s = await create();
        await s.setSetting('a', '1');
        await s.setSetting('b', '2');
        expect(await s.getSetting('a')).toBe('1');
        expect(await s.getSetting('b')).toBe('2');
      });
    });

    describe('sync outbox', () => {
      const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

      /** The one pending operation of a storage that holds exactly one. */
      const only = async (s: Storage) => {
        const ops = await s.listPendingOperations(10);
        expect(ops).toHaveLength(1);
        return ops[0];
      };

      it('queues an upsert, with the values and a new sync id, for a new movement', async () => {
        const s = await create();
        await s.addMovement(input({ note: '  Lunch ' }));
        const op = await only(s);
        expect(op.syncId).toMatch(UUID);
        expect(op).toMatchObject({
          op: 'upsert',
          version: 1,
          status: 'pending',
          reason: null,
          movement: { date: '2026-03-10', category: 'dining', amountCents: 1250, note: 'Lunch' },
        });
      });

      it('gives every movement its own sync id, even identical ones', async () => {
        const s = await create();
        await s.addMovement(input());
        await s.addMovement(input());
        const ids = (await s.listPendingOperations(10)).map((o) => o.syncId);
        expect(new Set(ids).size).toBe(2);
      });

      it('keeps one operation per movement: an edit sends the latest values', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        const first = await only(s);
        await s.updateMovement(m.id, input({ amountCents: 2000 }));
        await s.updateMovement(m.id, input({ amountCents: 3000, note: 'Final' }));
        const op = await only(s);
        expect(op.syncId).toBe(first.syncId);
        expect(op.version).toBeGreaterThan(first.version);
        expect(op.movement).toMatchObject({ amountCents: 3000, note: 'Final' });
      });

      it('carries the tags of the movement, and none when it has none', async () => {
        const s = await create();
        await s.addMovement(input({ amountCents: 1, tags: ['kids', 'holiday'] }));
        await s.addMovement(input({ amountCents: 2 }));
        const [tagged, plain] = await s.listPendingOperations(10);
        expect(tagged.movement?.tags).toEqual(['holiday', 'kids']);
        expect(plain.movement).not.toHaveProperty('tags');
      });

      it('queues the tagged movements again, once each, with a newer version', async () => {
        const s = await create();
        const a = await s.addMovement(input({ amountCents: 1, tags: ['a'] }));
        await s.addMovement(input({ amountCents: 2 }));
        await s.addMovement(input({ amountCents: 3, tags: ['b'] }));
        for (const op of await s.listPendingOperations(10)) {
          await s.markOperationsAttempted([op.syncId]);
          await s.acknowledgeOperation(op.syncId, op.version);
        }
        expect(await s.countOperations()).toEqual({ pending: 0, attention: 0 });

        expect(await s.requeueTaggedMovements()).toBe(2);
        const ops = await s.listPendingOperations(10);
        expect(ops.map((o) => o.movement?.amountCents)).toEqual([1, 3]);
        expect(ops.every((o) => o.op === 'upsert' && o.status === 'pending')).toBe(true);
        expect(ops[0].movement?.tags).toEqual(['a']);

        // Queued twice it is still one operation, and a delete meanwhile still wins.
        await s.requeueTaggedMovements();
        expect(await s.listPendingOperations(10)).toHaveLength(2);
        await s.deleteMovement(a.id);
        expect((await s.listPendingOperations(10)).map((o) => o.op)).toEqual(['delete', 'upsert']);
      });

      it('queues nothing again when no movement has tags', async () => {
        const s = await create();
        await s.addMovement(input());
        const [op] = await s.listPendingOperations(10);
        await s.acknowledgeOperation(op.syncId, op.version);
        expect(await s.requeueTaggedMovements()).toBe(0);
        expect(await s.countOperations()).toEqual({ pending: 0, attention: 0 });
      });

      it('lists the oldest first, and an edit does not change the order', async () => {
        const s = await create();
        const a = await s.addMovement(input({ amountCents: 1 }));
        await s.addMovement(input({ amountCents: 2 }));
        await s.addMovement(input({ amountCents: 3 }));
        await s.updateMovement(a.id, input({ amountCents: 10 }));
        const ops = await s.listPendingOperations(10);
        expect(ops.map((o) => o.movement?.amountCents)).toEqual([10, 2, 3]);
        expect((await s.listPendingOperations(2)).map((o) => o.movement?.amountCents)).toEqual([
          10, 2,
        ]);
      });

      it('removes an acknowledged operation and marks nothing else', async () => {
        const s = await create();
        await s.addMovement(input({ amountCents: 1 }));
        await s.addMovement(input({ amountCents: 2 }));
        const [first] = await s.listPendingOperations(10);
        await s.acknowledgeOperation(first.syncId, first.version);
        const left = await s.listPendingOperations(10);
        expect(left.map((o) => o.movement?.amountCents)).toEqual([2]);
        expect(await s.countOperations()).toEqual({ pending: 1, attention: 0 });
        // Acknowledging again changes nothing.
        await s.acknowledgeOperation(first.syncId, first.version);
        expect(await s.countOperations()).toEqual({ pending: 1, attention: 0 });
      });

      it('knows the first and last month that have a movement', async () => {
        const s = await create();
        expect(await s.movementMonthRange()).toBeNull();
        const a = await s.addMovement(input({ date: '2026-10-05' }));
        await s.addMovement(input({ date: '2027-01-20' }));
        await s.addMovement(input({ date: '2026-12-01' }));
        expect(await s.movementMonthRange()).toEqual({ first: '2026-10', last: '2027-01' });
        await s.deleteMovement(a.id);
        expect(await s.movementMonthRange()).toEqual({ first: '2026-12', last: '2027-01' });
      });

      it('lists only the new movements waiting to be sent, not edits or deletes of known ones', async () => {
        const s = await create();
        const known = await s.addMovement(input({ amountCents: 100 }));
        const edited = await s.addMovement(input({ amountCents: 200 }));
        const removed = await s.addMovement(input({ amountCents: 300 }));
        for (const op of await s.listPendingOperations(10)) {
          await s.acknowledgeOperation(op.syncId, op.version);
        }
        expect(await s.listUnsentNewMovements()).toEqual([]);

        await s.updateMovement(edited.id, input({ amountCents: 250 }));
        await s.deleteMovement(removed.id);
        await s.addMovement(input({ amountCents: 400, date: '2026-04-02', note: 'new' }));
        expect(await s.listUnsentNewMovements()).toEqual([
          { date: '2026-04-02', category: 'dining', amountCents: 400, note: 'new' },
        ]);
        expect(known.amountCents).toBe(100);

        // Edited before it was ever sent: still new, with its latest values.
        const fresh = await s.addMovement(input({ amountCents: 500 }));
        await s.updateMovement(fresh.id, input({ amountCents: 550 }));
        expect((await s.listUnsentNewMovements()).map((m) => m.amountCents)).toEqual([400, 550]);
        // Deleted before it was ever sent: gone.
        await s.deleteMovement(fresh.id);
        expect((await s.listUnsentNewMovements()).map((m) => m.amountCents)).toEqual([400]);
      });

      it('keeps a change made while the older version was being sent', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        const sent = await only(s);
        await s.markOperationsAttempted([sent.syncId]);
        await s.updateMovement(m.id, input({ amountCents: 9999 }));
        await s.acknowledgeOperation(sent.syncId, sent.version);
        const op = await only(s);
        expect(op.movement?.amountCents).toBe(9999);
      });

      it('queues nothing when a movement the server never heard of is deleted', async () => {
        const s = await create();
        const keep = await s.addMovement(input({ amountCents: 1 }));
        const gone = await s.addMovement(input({ amountCents: 2 }));
        await s.deleteMovement(gone.id);
        const ops = await s.listPendingOperations(10);
        expect(ops.map((o) => o.movement?.amountCents)).toEqual([1]);
        expect(await s.getMovement(keep.id)).not.toBeNull();
        expect(await s.countOperations()).toEqual({ pending: 1, attention: 0 });
      });

      it('queues a delete when the server has acknowledged the movement', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        const sent = await only(s);
        await s.acknowledgeOperation(sent.syncId, sent.version);
        await s.deleteMovement(m.id);
        const op = await only(s);
        expect(op).toMatchObject({ syncId: sent.syncId, op: 'delete', movement: null });
        await s.acknowledgeOperation(op.syncId, op.version);
        expect(await s.countOperations()).toEqual({ pending: 0, attention: 0 });
      });

      it('queues a delete when the movement is deleted while it is being sent', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        const sent = await only(s);
        await s.markOperationsAttempted([sent.syncId]);
        await s.deleteMovement(m.id);
        const op = await only(s);
        expect(op).toMatchObject({ syncId: sent.syncId, op: 'delete' });
        // The answer to the older upsert arrives: the delete must stay queued.
        await s.acknowledgeOperation(sent.syncId, sent.version);
        expect(await only(s)).toMatchObject({ syncId: sent.syncId, op: 'delete' });
      });

      it('queues a delete for a movement changed after the server acknowledged it', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        const sent = await only(s);
        await s.acknowledgeOperation(sent.syncId, sent.version);
        await s.updateMovement(m.id, input({ amountCents: 5 }));
        expect(await only(s)).toMatchObject({ op: 'upsert', movement: { amountCents: 5 } });
        await s.deleteMovement(m.id);
        expect(await only(s)).toMatchObject({ syncId: sent.syncId, op: 'delete' });
      });

      it('moves a refused operation to attention and back when the movement is edited', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        const sent = await only(s);
        await s.rejectOperation(sent.syncId, sent.version, 'unknown category "dining"');
        expect(await s.listPendingOperations(10)).toEqual([]);
        expect(await s.countOperations()).toEqual({ pending: 0, attention: 1 });
        expect(await s.listAttentionOperations()).toMatchObject([
          { syncId: sent.syncId, status: 'attention', reason: 'unknown category "dining"' },
        ]);

        await s.updateMovement(m.id, input({ category: 'rent' }));
        expect(await s.listAttentionOperations()).toEqual([]);
        expect(await only(s)).toMatchObject({ status: 'pending', reason: null });
      });

      it('ignores a refusal of a version that has been replaced', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        const sent = await only(s);
        await s.updateMovement(m.id, input({ amountCents: 7 }));
        await s.rejectOperation(sent.syncId, sent.version, 'too late');
        expect(await only(s)).toMatchObject({ status: 'pending', movement: { amountCents: 7 } });
      });

      it('queues a delete for a refused movement that is deleted', async () => {
        const s = await create();
        const m = await s.addMovement(input());
        const sent = await only(s);
        await s.markOperationsAttempted([sent.syncId]);
        await s.rejectOperation(sent.syncId, sent.version, 'no');
        await s.deleteMovement(m.id);
        expect(await only(s)).toMatchObject({
          syncId: sent.syncId,
          op: 'delete',
          status: 'pending',
        });
        expect(await s.listAttentionOperations()).toEqual([]);
      });

      it('has nothing to send when empty, and ignores unknown ids', async () => {
        const s = await create();
        expect(await s.listPendingOperations(10)).toEqual([]);
        expect(await s.countOperations()).toEqual({ pending: 0, attention: 0 });
        await s.acknowledgeOperation('nope', 1);
        await s.rejectOperation('nope', 1, 'x');
        await s.markOperationsAttempted(['nope']);
        await s.markOperationsAttempted([]);
        expect(await s.countOperations()).toEqual({ pending: 0, attention: 0 });
      });
    });
  });
}
