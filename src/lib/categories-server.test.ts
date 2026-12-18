import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './categories.ts';

// The app repeats the server's category names, directions and roles by hand.
// This compares them with the public demo household of household-webapp, the
// reference set the server ships. It needs the network, so it runs only when
// CHECK_SERVER_CATEGORIES=1 (the `categories` job in CI; locally:
// `npm run test:categories`).
const URL =
  process.env.SERVER_CATEGORIES_URL ??
  'https://raw.githubusercontent.com/tiagorocha94/household-webapp/main/demo/cashflow_categories.csv';

interface Row {
  name: string;
  direction: string;
  role: string;
}

/** The name, direction and role columns of the server's CSV (no quoted commas in them). */
function parse(csv: string): Row[] {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const columns = header.split(',');
  const at = (name: string) => columns.indexOf(name);
  return lines.map((line) => {
    const cells = line.split(',');
    return {
      name: cells[at('name')],
      direction: cells[at('direction')],
      role: cells[at('role')] ?? '',
    };
  });
}

describe.skipIf(process.env.CHECK_SERVER_CATEGORIES !== '1')(
  'categories against the server',
  () => {
    it('has the names, directions and roles of household-webapp', async () => {
      const response = await fetch(URL);
      expect(response.ok, `${URL} answered ${response.status}`).toBe(true);
      const server = parse(await response.text());

      const app = CATEGORIES.map((c) => ({
        name: c.name,
        direction: c.direction,
        role: c.role ?? '',
      }));
      const byName = (a: Row, b: Row) => a.name.localeCompare(b.name);
      // The app only repeats the role of the categories that can carry a detail:
      // savings, investments, goals, credits and insurance, which is every role there is.
      expect([...app].sort(byName)).toEqual([...server].sort(byName));
    });
  },
);
