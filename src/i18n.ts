import hu, { type Translations } from '@/locales/hu';
import en from '@/locales/en';
import de from '@/locales/de';
import type { LocalizedText, RunDefeatStats } from '@/types/game-state';

export const languages = ['hu-HU', 'en-US', 'de-DE'] as const;
export type Language = (typeof languages)[number];
export const languageLabels: Record<Language, string> = { 'hu-HU': 'HU', 'en-US': 'EN', 'de-DE': 'DE' };
const translationLanguage: Record<Language, keyof LocalizedText> = {
  'hu-HU': 'hu', 'en-US': 'en', 'de-DE': 'de',
};
const translations: Record<Language, Translations> = { 'hu-HU': hu, 'en-US': en, 'de-DE': de };

export function isLanguage(value: unknown): value is Language {
  return languages.some(language => language === value);
}

export function normalizeLanguage(value: unknown): Language | null {
  if (typeof value !== 'string') return null;
  try {
    const [canonical] = Intl.getCanonicalLocales(value);
    return languages.find(language => language === canonical) ?? null;
  } catch {
    return null;
  }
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
export function formatDefeats(language: Language, stats: RunDefeatStats): string {
  return format(language, 'defeatedTargets', {
    defeated: stats.defeated.toLocaleString(language),
    total: stats.total.toLocaleString(language),
    percent: Math.floor(stats.defeated * 100 / stats.total),
  });
}
export function levelName(language: Language, names: LocalizedText): string {
  return names[translationLanguage[language]];
}
export function biomeName(language: Language, names: LocalizedText): string {
  return names[translationLanguage[language]];
}

export class GameRuleError extends Error {
  readonly key: TextKey;
  constructor(key: TextKey) {
    super(text('hu-HU', key));
    this.key = key;
  }
}
