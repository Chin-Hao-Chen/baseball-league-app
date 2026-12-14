import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { dictionaries, type Lang } from '@/i18n/strings';

const STORAGE_KEY = 'app.language';
const supported = Object.keys(dictionaries) as Lang[];

function deviceLanguage(): Lang {
  for (const locale of getLocales()) {
    const code = locale.languageCode as Lang | null;
    if (code && supported.includes(code)) return code;
  }
  return 'en';
}

// 依「a.b.c」路徑取出文字，並代入 {n} 這類參數
function lookup(lang: Lang, key: string, params?: Record<string, string | number>): string {
  const find = (l: Lang) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dictionaries[l]);
  const raw = find(lang) ?? find('en');
  const text = typeof raw === 'string' ? raw : key;
  return params ? text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? `{${k}}`)) : text;
}

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  locale: string; // 給日期格式用，例如 de-CH
};

const I18nContext = createContext<I18n>({
  lang: 'en',
  setLang: () => {},
  t: (key) => key,
  locale: 'en',
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLanguage);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved && supported.includes(saved as Lang)) setLangState(saved as Lang);
    });
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    AsyncStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18n>(() => {
    const region = getLocales()[0]?.regionCode;
    return {
      lang,
      setLang,
      t: (key, params) => lookup(lang, key, params),
      locale: region ? `${lang}-${region}` : lang,
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
