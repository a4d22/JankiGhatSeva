"use client";

import Link from "next/link";
import { LogoMark } from "@/components/LogoMark";
import { useLanguage } from "@/components/LanguageProvider";

/** Compact segmented switch: हिंदी | English. Used on the booking page and the admin page. */
export function LanguageToggle() {
  const { lang, setLang } = useLanguage();
  const option = (value: "hi" | "en", label: string) => (
    <button
      type="button"
      onClick={() => setLang(value)}
      aria-pressed={lang === value}
      className={`min-h-9 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-all ${
        lang === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div role="group" aria-label="Language" className="inline-flex shrink-0 rounded-full bg-stone-100 p-1">
      {option("hi", "हिंदी")}
      {option("en", "English")}
    </div>
  );
}

export function SiteHeader() {
  const { t } = useLanguage();
  return (
    <header className="sticky top-0 z-30 border-b border-line-soft bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-4 py-3">
        <Link href="/" aria-label={t("brand.name")} className="flex min-w-0 items-center gap-3 rounded-xl">
          <LogoMark className="h-10 w-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-tight tracking-tight text-ink">
              {t("brand.name")}
            </h1>
            <p className="truncate text-xs text-muted">{t("brand.subtitle")}</p>
          </div>
        </Link>
        <LanguageToggle />
      </div>
    </header>
  );
}
