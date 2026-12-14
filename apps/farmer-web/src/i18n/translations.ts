import type { LanguageCode, Translation } from './types';
import { english } from './locales/en';
import { hindi } from './locales/hi';

export { english, hindi };

export const translations: Record<LanguageCode, Translation> = {
  en: english,
  hi: hindi,
};
