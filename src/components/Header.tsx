"use client";

import { LogoMark } from "@/components/LogoMark";
import { useLanguage } from "@/components/LanguageProvider";

/** Prominent top-right toggle: हिंदी / English. Used on both the booking page and the admin page. */
export function LanguageToggle() {
  const { lang, setLang } = useLanguage();
  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex shrink-0 overflow-hidden rounded-full border-2 border-brand text-sm font-semibold"
    >
      <button
        type="button"
        onClick={() => setLang("hi")}
        aria-pressed={lang === "hi"}
        className={`min-h-11 whitespace-nowrap px-3 transition-colors ${lang === "hi" ? "bg-brand text-white" : "bg-white text-brand"}`}
      >
        हिंदी
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        className={`min-h-11 whitespace-nowrap px-3 transition-colors ${lang === "en" ? "bg-brand text-white" : "bg-white text-brand"}`}
      >
        English
      </button>
    </div>
  );
}

export function SiteHeader() {
  const { t } = useLanguage();
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-lg items-start justify-between gap-3 px-4 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <LogoMark className="h-14 w-14 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight text-ink">{t("brand.name")}</h1>
            <p className="mt-1 text-sm text-muted">{t("brand.subtitle")}</p>
          </div>
        </div>
        <LanguageToggle />
      </div>
    </header>
  );
}
