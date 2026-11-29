import hu, { type Translations } from './locales/hu.ts';
import en from './locales/en.ts';
import de from './locales/de.ts';

export const languages = ['hu', 'en', 'de'] as const;
export type Language = (typeof languages)[number];
export const locales: Record<Language, string> = { hu: 'hu-HU', en: 'en-US', de: 'de-DE' };
const translations: Record<Language, Translations> = { hu, en, de };
const levelTranslations = [['level1', 'biome1'], ['level2', 'biome2'], ['level3', 'biome3']] as const;

export function isLanguage(value: unknown): value is Language {
  return languages.some(language => language === value);
}

export type TextKey = keyof typeof hu;
export function text(language: Language, key: TextKey): string {
  return translations[language][key];
}
export function format(language: Language, key: TextKey, values: Record<string, string | number>): string {
  let result = text(language, key);
  for (const [name, value] of Object.entries(values)) result = result.replaceAll(`{${name}}`, String(value));
  return result;
}
export function levelName(language: Language, id: number): string {
  const keys = levelTranslations[id - 1];
  if (!keys) throw new Error(text(language, 'invalidLevel'));
  return text(language, keys[0]);
}
export function biomeName(language: Language, id: number): string {
  const keys = levelTranslations[id - 1];
  if (!keys) throw new Error(text(language, 'invalidLevel'));
  return text(language, keys[1]);
}

export class GameRuleError extends Error {
  readonly key: TextKey;
  constructor(key: TextKey) {
    super(text('hu', key));
    this.key = key;
  }
}
