// Which features the household server runs (household-webapp's `modules` setting, reported by its
// /info). A server can run only some of them, say cashflow and goals; the phone then leaves out
// what is not there: the menu pages, the details of a movement and the reads for them.
//
// Cashflow is what this app is for, so it is never hidden. Until the server has said (an older
// server never does, and a phone that has not connected yet has not been told), every module counts
// as running.

export const MODULE_NAMES = [
  'cashflow',
  'goals',
  'savings',
  'credits',
  'investments',
  'insurance',
] as const;

export type ModuleName = (typeof MODULE_NAMES)[number];

/** The modules the server runs, or null when it has not said. */
export type ServerModules = readonly ModuleName[] | null;

/** What a server's /info answer says about its modules; null when it says nothing usable. */
export function parseServerModules(body: unknown): ServerModules {
  if (typeof body !== 'object' || body === null) return null;
  const list = (body as Record<string, unknown>).modules;
  if (!Array.isArray(list)) return null;
  return MODULE_NAMES.filter((name) => list.includes(name));
}

/** Whether a module runs. Without a module name, or while it is not known, it does. */
export function runs(modules: ServerModules, name: ModuleName | undefined): boolean {
  return name === undefined || modules === null || modules.includes(name);
}

// The modules as last known, for the code that has no screen to hand them to. The app sets it when
// it starts and whenever the server answers.
let known: ServerModules = null;

export function setServerModules(modules: ServerModules): void {
  known = modules;
}

export function serverModules(): ServerModules {
  return known;
}

/** Whether a module runs, by what the server last said. */
export function moduleRuns(name: ModuleName | undefined): boolean {
  return runs(known, name);
}
