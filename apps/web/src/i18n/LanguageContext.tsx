import { App as AntdApp, ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import zhCN from 'antd/locale/zh_CN';
import zhTW from 'antd/locale/zh_TW';
import dayjs from 'dayjs';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { antdTheme } from '../designTokens';
import {
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  messageDictionaries,
  type LanguageCode,
} from './messages';

type TemplateParams = Record<string, string | number>;

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  t: (path: string, params?: TemplateParams) => string;
  pageTitle: (pageId: string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function isLanguageCode(value: string | null): value is LanguageCode {
  return value !== null && SUPPORTED_LANGUAGES.some((language) => language === value);
}

function initialLanguage(): LanguageCode {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguageCode(stored)) return stored;
  } catch {
    // Storage may be unavailable; the default language remains usable.
  }
  return 'zh-CN';
}

function readPath(dictionary: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => (
    current && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined
  ), dictionary);
}

function formatTemplate(value: string, params?: TemplateParams): string {
  if (!params) return value;
  return Object.entries(params).reduce(
    (result, [key, replacement]) => result.replaceAll(`{${key}}`, String(replacement)),
    value,
  );
}

const antdLocales = {
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  'en-US': enUS,
} as const;

const dayjsLocales = {
  'zh-CN': 'zh-cn',
  'zh-TW': 'zh-tw',
  'en-US': 'en',
} as const;

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(initialLanguage);

  useEffect(() => {
    dayjs.locale(dayjsLocales[language]);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // The selected language remains active for the current session.
    }
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage: setLanguageState,
    t: (path, params) => {
      const resolved = readPath(messageDictionaries[language], path);
      if (typeof resolved === 'string') return formatTemplate(resolved, params);
      const fallback = readPath(messageDictionaries['zh-CN'], path);
      return typeof fallback === 'string' ? formatTemplate(fallback, params) : path;
    },
    pageTitle: (pageId, fallback) => {
      const resolved = readPath(messageDictionaries[language], `pages.${pageId}`);
      if (typeof resolved === 'string') return resolved;
      return fallback ?? pageId;
    },
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function ThemedConfig({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  return (
    <ConfigProvider locale={antdLocales[language]} theme={antdTheme}>
      <AntdApp>{children}</AntdApp>
    </ConfigProvider>
  );
}

export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used within LanguageProvider');
  return value;
}
