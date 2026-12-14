import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode
} from 'react';

import type {
  LanguageCode,
  Translation
} from './types';

import {
  translations
} from './translations';

export const languageNames: Record<
  LanguageCode,
  string
> = {
  en: 'English',
  hi: 'हिन्दी'
};

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (
    language: LanguageCode
  ) => void;
  t: Translation;
}

const LanguageContext =
  createContext<LanguageContextValue | null>(
    null
  );

interface LanguageProviderProps {
  children: ReactNode;
  initialLanguage?: LanguageCode;
}

const LANGUAGE_STORAGE_KEY = 'farm_ai_language';

export function LanguageProvider({
  children,
  initialLanguage = 'en'
}: LanguageProviderProps) {
  const [
    language,
    setLanguageState
  ] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved && (saved in translations || saved === 'en')) {
        return saved as LanguageCode;
      }
    } catch {
      // ignore
    }
    return initialLanguage;
  });

  const setLanguage = (newLang: LanguageCode) => {
    setLanguageState(newLang);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, newLang);
    } catch {
      // ignore
    }
  };

  const t = useMemo(() => {
    return {
      ...translations.en,
      ...(translations[language] || {})
    } as Translation;
  }, [language]);

  const value =
    useMemo(
      () => ({
        language,
        setLanguage,
        t
      }),
      [language, t]
    );

  return (
    <LanguageContext.Provider
      value={value}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context =
    useContext(LanguageContext);

  if (!context) {
    throw new Error(
      'useLanguage must be used inside LanguageProvider.'
    );
  }

  return context;
}

export type {
  LanguageCode,
  Translation
};
