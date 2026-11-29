import { afterEach, describe, expect, it } from 'vitest';
import { CATEGORIES } from '../categories.ts';
import { categoryNamesPt, groupNamesPt } from './category-names.ts';
import { en } from './en.ts';
import { categoryLabel, detectLocale, getLocale, groupLabel, setLocale, t } from './index.ts';
import { LANGUAGE_KEY, loadChoice, parseChoice, resolveLocale, saveChoice } from './preference.ts';
import { pt } from './pt.ts';
import { MemoryStorage } from '../storage/memory.ts';

afterEach(() => setLocale('en'));

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('the dictionaries', () => {
  it('have exactly the same keys', () => {
    expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort());
  });

  it('use the same placeholders in both languages', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(pt[key]), key).toEqual(placeholders(en[key]));
    }
  });

  it('have no empty text and no leftover English in the Portuguese one', () => {
    for (const key of Object.keys(pt) as (keyof typeof en)[]) {
      expect(pt[key].trim().length, key).toBeGreaterThan(0);
    }
    const same = (Object.keys(en) as (keyof typeof en)[]).filter(
      (k) => pt[k] === en[k] && en[k].length > 8,
    );
    expect(same).toEqual([]);
  });
});

describe('detectLocale', () => {
  it('uses Portuguese when the phone is set to it', () => {
    expect(detectLocale(['pt-PT'])).toBe('pt');
    expect(detectLocale(['pt-BR', 'en-US'])).toBe('pt');
    expect(detectLocale(['PT'])).toBe('pt');
    expect(detectLocale(['pt_PT'])).toBe('pt');
  });

  it('uses English for English and for anything else', () => {
    expect(detectLocale(['en-GB'])).toBe('en');
    expect(detectLocale(['fr-FR'])).toBe('en');
    expect(detectLocale([])).toBe('en');
    expect(detectLocale([''])).toBe('en');
  });

  it('lets the first supported language decide', () => {
    expect(detectLocale(['en-US', 'pt-PT'])).toBe('en');
    expect(detectLocale(['fr-FR', 'pt-PT', 'en-US'])).toBe('pt');
  });
});

describe('t and tn', () => {
  it('defaults to English and fills in placeholders', () => {
    expect(getLocale()).toBe('en');
    expect(t('form.add')).toBe('Add movement');
    expect(t('sync.connectedAs', { name: 'alice' })).toBe('Signed in as alice.');
  });

  it('switches language', () => {
    setLocale('pt');
    expect(t('form.add')).toBe('Adicionar movimento');
    expect(t('common.loadMonthError', { message: 'x' })).toBe(
      'Não foi possível carregar este mês: x',
    );
  });

  it('keeps an unknown placeholder visible instead of failing', () => {
    expect(t('sync.connectedAs')).toBe('Signed in as {name}.');
  });
});

describe('language choice', () => {
  it('reads a stored choice and treats anything else as "system"', () => {
    expect(parseChoice('pt')).toBe('pt');
    expect(parseChoice('en')).toBe('en');
    expect(parseChoice('system')).toBe('system');
    expect(parseChoice(null)).toBe('system');
    expect(parseChoice('fr')).toBe('system');
    expect(parseChoice('')).toBe('system');
  });

  it('follows the phone for "system" and ignores it for a forced language', () => {
    expect(resolveLocale('system', ['pt-PT'])).toBe('pt');
    expect(resolveLocale('system', ['fr-FR'])).toBe('en');
    expect(resolveLocale('en', ['pt-PT'])).toBe('en');
    expect(resolveLocale('pt', ['en-GB'])).toBe('pt');
  });

  it('is stored in the settings and defaults to "system"', async () => {
    const storage = new MemoryStorage();
    expect(await loadChoice(storage)).toBe('system');
    await saveChoice(storage, 'pt');
    expect(await loadChoice(storage)).toBe('pt');
    expect(await storage.getSetting(LANGUAGE_KEY)).toBe('pt');
  });
});

describe('category names', () => {
  it('have a Portuguese name for every category in the list', () => {
    for (const c of CATEGORIES) {
      expect(categoryNamesPt[c.name], c.name).toBeTruthy();
    }
  });

  it('have no Portuguese name for a category that does not exist', () => {
    const known = new Set(CATEGORIES.map((c) => c.name));
    for (const name of Object.keys(categoryNamesPt)) expect(known.has(name), name).toBe(true);
  });

  it('show the stored name in English and the Portuguese name in Portuguese', () => {
    expect(categoryLabel('Groceries')).toBe('Groceries');
    setLocale('pt');
    expect(categoryLabel('Groceries')).toBe('Supermercado');
    expect(categoryLabel('Bank Fees')).toBe('Comissões bancárias');
  });

  it('show an unknown name as it is, in both languages', () => {
    expect(categoryLabel('test')).toBe('test');
    setLocale('pt');
    expect(categoryLabel('test')).toBe('test');
    expect(categoryLabel('toString')).toBe('toString');
  });

  it('show a budget group by its stored name in English and in Portuguese', () => {
    expect(groupLabel('Goals & Savings')).toBe('Goals & Savings');
    setLocale('pt');
    expect(groupLabel('Essential')).toBe('Essencial');
    expect(groupLabel('Goals & Savings')).toBe('Objetivos e poupança');
    expect(Object.keys(groupNamesPt)).toEqual([
      'Essential',
      'Investment',
      'Goals & Savings',
      'Fun',
    ]);
  });

  it('show a group without a translation as it is, in both languages', () => {
    expect(groupLabel('Holidays')).toBe('Holidays');
    setLocale('pt');
    expect(groupLabel('Holidays')).toBe('Holidays');
    expect(groupLabel('toString')).toBe('toString');
  });

  it('keep the two "gift" and the two "others" categories apart in Portuguese', () => {
    setLocale('pt');
    expect(categoryLabel('Gift')).not.toBe(categoryLabel('Gifts'));
    expect(categoryLabel('Others')).not.toBe(categoryLabel('Miscellaneous'));
    const labels = CATEGORIES.map((c) => categoryLabel(c.name));
    expect(new Set(labels).size).toBe(labels.length);
  });
});
