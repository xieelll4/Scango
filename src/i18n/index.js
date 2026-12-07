import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from './en';
import fil from './fil';

const STORAGE_KEY = '@prescription_reader:language';
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'fil', label: 'Filipino' },
];
const TABLES = { en, fil };

/** Looks up a string; falls back to English, then to the key itself. */
export function translate(language, key, vars) {
  const template = TABLES[language]?.[key] ?? en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match));
}

const I18nContext = createContext({ language: 'en', setLanguage: async () => {} });

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState('en');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored && TABLES[stored]) setLanguageState(stored);
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback(async (code) => {
    if (!TABLES[code]) return;
    setLanguageState(code);
    await AsyncStorage.setItem(STORAGE_KEY, code);
  }, []);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useLanguage() {
  return useContext(I18nContext);
}

/** Returns t(key, vars) for the current language. */
export function useT() {
  const { language } = useContext(I18nContext);
  return useCallback((key, vars) => translate(language, key, vars), [language]);
}
