import { describe, expect, it } from 'vitest';
import { CATEGORIES, UNKNOWN_CATEGORY } from './categories.ts';
import { ICON_NAMES, iconComponent } from './icons.ts';

describe('icon registry', () => {
  it('has every category icon registered', () => {
    const names: readonly string[] = ICON_NAMES;
    for (const c of CATEGORIES) {
      expect(names.includes(c.icon), `${c.name} uses ${c.icon}`).toBe(true);
    }
    expect(names.includes(UNKNOWN_CATEGORY.icon)).toBe(true);
  });

  it('uses kebab-case Lucide names and resolves each to a component', () => {
    for (const name of ICON_NAMES) {
      expect(name).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
      expect(iconComponent(name)).toBeTruthy();
    }
  });
});
