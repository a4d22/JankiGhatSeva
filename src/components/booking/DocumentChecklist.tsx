"use client";

import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import type { DictKey } from "@/lib/i18n";

/** Documents families should keep ready. Ticks are a reminder only: nothing is sent or checked online. */
const DOCUMENTS: readonly { id: string; text: DictKey }[] = [
  { id: "deathNote", text: "docs.death" },
  { id: "deceasedId", text: "docs.deceasedId" },
  { id: "bookerId", text: "docs.id" },
];

export function DocumentChecklist() {
  const { t } = useLanguage();
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  return (
    <section aria-labelledby="docs-heading" className="card p-5">
      <h2 id="docs-heading" className="text-base font-semibold text-ink">
        {t("docs.title")}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">{t("docs.tapHint")}</p>
      <ul className="mt-4 flex flex-col gap-2">
        {DOCUMENTS.map(({ id, text }) => (
          <li key={id}>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
                ticked[id] ? "border-brand bg-brand-soft/50" : "border-line-soft bg-white hover:border-line"
              }`}
            >
              <input
                type="checkbox"
                checked={Boolean(ticked[id])}
                onChange={(e) => setTicked((prev) => ({ ...prev, [id]: e.target.checked }))}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#B45309]"
              />
              <span className="text-sm leading-relaxed text-ink">{t(text)}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs leading-relaxed text-muted">{t("docs.note")}</p>
    </section>
  );
}
