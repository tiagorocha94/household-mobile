// The "Where did it go?" section of the movement form and the recurring form: what was typed, the
// accounts it can go to, and what the typing makes of it. Both forms use it as it is. Call it while
// a component starts, because it sets up effects. Each input is a function, so the effects see the
// current value.
import type { AccountsSnapshot } from './accounts.ts';
import { loadAccountsCache, refreshAccountsCache } from './accounts-load.ts';
import {
  buildDetail,
  emptyDetailFields,
  fieldsFromDetail,
  type DetailFields,
} from './detail-form.ts';
import { detailKindFor, type MovementDetail } from './movement-detail.ts';
import type { Storage } from './storage/index.ts';
import { createReader } from './sync/client.ts';
import { untrack } from 'svelte';

export interface DetailInputs {
  storage: () => Storage;
  /** The person this phone belongs to; the accounts are read only when it is connected. */
  person: () => string | null;
  /** The category picked in the form. */
  category: () => string | null;
  /** The amount typed in the form, in cents; null when it is not a valid amount. */
  amountCents: () => number | null;
}

export function createDetailState(inputs: DetailInputs) {
  let fields = $state<DetailFields>(emptyDetailFields());
  let accounts = $state<AccountsSnapshot | null>(null);
  // Set when a recurring movement or an existing detail fills the fields: not to be cleared.
  let kindShown = $state<ReturnType<typeof detailKindFor>>(null);
  let stored: DetailFields | null = null;
  const reader = createReader();

  // The accounts as last known, then a silent refresh; without them the section only says so.
  $effect(() => {
    if (inputs.person() === null) return;
    const storage = inputs.storage();
    let stale = false;
    void (async () => {
      const cached = await loadAccountsCache(storage).catch(() => null);
      if (!stale && cached) accounts = cached;
      const fresh = await refreshAccountsCache(storage, reader);
      if (!stale && fresh) accounts = fresh;
    })();
    return () => {
      stale = true;
    };
  });

  const kind = $derived.by(() => {
    const category = inputs.category();
    return category === null ? null : detailKindFor(category);
  });
  // A different kind of category drops what was typed for the old one.
  $effect(() => {
    const next = kind;
    untrack(() => {
      if (next === kindShown) return;
      kindShown = next;
      fields = stored && next !== null ? stored : emptyDetailFields();
      stored = null;
    });
  });

  const result = $derived.by(() => {
    if (kind === null || accounts === null) return null;
    const instruments =
      kind === 'investments'
        ? (accounts.investments.find((a) => a.id === fields.accountId)?.instruments ?? [])
        : [];
    return buildDetail(kind, fields, inputs.amountCents(), instruments);
  });

  return {
    /** What was typed; the section binds to it. */
    get fields(): DetailFields {
      return fields;
    },
    set fields(next: DetailFields) {
      fields = next;
    },
    /** The accounts the money can go to; null until they are known. */
    get accounts(): AccountsSnapshot | null {
      return accounts;
    },
    /** The kind of detail the category has; null when it has none. */
    get kind() {
      return kind;
    },
    /** The detail the typing makes, or the errors; null while it cannot be told yet. */
    get result() {
      return result;
    },
    /** Fills the fields from a detail already saved, once the category's kind is known. */
    restore(detail: MovementDetail) {
      stored = fieldsFromDetail(detail);
      kindShown = null;
    },
  };
}
