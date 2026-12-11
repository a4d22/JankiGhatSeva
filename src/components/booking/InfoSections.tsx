"use client";

import { ChevronDown, FileText, IdCard, Phone } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { DictKey } from "@/lib/i18n";

const HOW_STEPS: DictKey[] = ["how.step1", "how.step2", "how.step3"];
const FAQ_KEYS: { q: DictKey; a: DictKey }[] = [
  { q: "faq.q1", a: "faq.a1" },
  { q: "faq.q2", a: "faq.a2" },
  { q: "faq.q3", a: "faq.a3" },
  { q: "faq.q4", a: "faq.a4" },
];

/** Public support number, set NEXT_PUBLIC_SUPPORT_PHONE in .env.local. Hidden when unset. */
const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.replace(/\s/g, "") ?? "";

export function InfoSections() {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-5">
      {/* How it works */}
      <section aria-labelledby="how-heading" className="rounded-2xl border border-line bg-white p-5">
        <h2 id="how-heading" className="text-lg font-bold text-ink">
          {t("how.title")}
        </h2>
        <ol className="mt-3 flex flex-col gap-3">
          {HOW_STEPS.map((key, i) => (
            <li key={key} className="flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                {i + 1}
              </span>
              <span className="pt-0.5 text-base leading-snug text-ink">{t(key)}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Documents */}
      <section aria-labelledby="docs-heading" className="rounded-2xl border border-line bg-white p-5">
        <h2 id="docs-heading" className="text-lg font-bold text-ink">
          {t("docs.title")}
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          <li className="flex items-center gap-3 text-base text-ink">
            <FileText className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            {t("docs.death")}
          </li>
          <li className="flex items-center gap-3 text-base text-ink">
            <IdCard className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            {t("docs.id")}
          </li>
        </ul>
        <p className="mt-3 text-sm text-muted">{t("docs.note")}</p>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-heading" className="flex flex-col gap-2">
        <h2 id="faq-heading" className="px-1 text-lg font-bold text-ink">
          {t("faq.title")}
        </h2>
        {FAQ_KEYS.map(({ q, a }) => (
          <details key={q} className="group rounded-2xl border border-line bg-white px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold text-ink">
              {t(q)}
              <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-muted">{t(a)}</p>
          </details>
        ))}
      </section>

      {SUPPORT_PHONE && (
        <a
          href={`tel:${SUPPORT_PHONE}`}
          className="flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white text-base font-bold text-ink"
        >
          <Phone className="h-5 w-5" aria-hidden="true" />
          {t("support.call")}
        </a>
      )}
    </div>
  );
}
