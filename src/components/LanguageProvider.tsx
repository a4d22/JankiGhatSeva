"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { dictionaries, interpolate, type DictKey, type Lang } from "@/lib/i18n";

const STORAGE_KEY = "jgs-lang";
const DEFAULT_LANG: Lang = "hi";

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
  tError: (code: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

// The language lives in localStorage and is exposed through useSyncExternalStore, so every
// component (and other tabs, via the "storage" event) sees the same value. The server snapshot
// is the default, which keeps server and first client render identical.
const listeners = new Set<() => void>();

function readStoredLang(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === "en" || saved === "hi" ? saved : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG; // storage may be blocked (private mode)
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function writeStoredLang(next: Lang) {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage failures; the change still applies for this page view.
  }
  listeners.forEach((notify) => notify());
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, readStoredLang, () => DEFAULT_LANG);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => writeStoredLang(next), []);
  const toggleLang = useCallback(() => writeStoredLang(lang === "hi" ? "en" : "hi"), [lang]);

  const value = useMemo<LanguageContextValue>(() => {
    const dict = dictionaries[lang];
    return {
      lang,
      setLang,
      toggleLang,
      t: (key, vars) => interpolate(dict[key], vars),
      tError: (code) => {
        const key = `err.${code}` as DictKey;
        return key in dict ? dict[key] : dict["err.generic"];
      },
    };
  }, [lang, setLang, toggleLang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside <LanguageProvider>");
  return ctx;
}
