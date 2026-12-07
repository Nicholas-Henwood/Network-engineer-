/**
 * Translations. English ships with the game; zu, xh, af and st will use the same keys.
 * Missing translations fall back to English.
 */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import common from './locales/en/common.json';

export const resources = { en: { common } } as const;

void i18next.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  defaultNS: 'common',
  ns: ['common'],
  interpolation: { escapeValue: false },
  returnNull: false,
  initAsync: false,
});

export default i18next;

/** A translate function with a simple signature (keys are checked by the strings test). */
export type Translate = (key: string, params?: Readonly<Record<string, unknown>>) => string;

export { useT } from './use-t';
