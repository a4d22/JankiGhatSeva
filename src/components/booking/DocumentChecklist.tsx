"use client";

import { useLanguage } from "@/components/LanguageProvider";
import { DOCUMENT_IDS, type DocumentId } from "@/lib/catalog";
import type { DictKey } from "@/lib/i18n";

/** Documents families should keep ready. All three must be ticked before the booking can continue. */
const DOCUMENTS: Record<DocumentId, DictKey> = {
  deathNote: "docs.death",
  deceasedId: "docs.deceasedId",
  bookerId: "docs.id",
};

export type DocumentTicks = Record<DocumentId, boolean>;

export const NO_DOCUMENTS_TICKED: DocumentTicks = { deathNote: false, deceasedId: false, bookerId: false };

interface Props {
  /** Controlled ticks. Omit both props for a read-only reminder list (e.g. on the confirmation screen). */
  ticked?: DocumentTicks;
  onToggle?: (id: DocumentId, value: boolean) => void;
}

export function DocumentChecklist({ ticked, onToggle }: Props) {
  const { t } = useLanguage();
  const interactive = Boolean(ticked && onToggle);
  const missing = interactive ? DOCUMENT_IDS.filter((id) => !ticked?.[id]).length : 0;

  return (
    <section aria-labelledby="docs-heading" className="card p-5">
      <h2 id="docs-heading" className="text-base font-semibold text-ink">
        {t("docs.title")}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">{interactive ? t("docs.tapHint") : t("docs.reminder")}</p>

      <ul className="mt-4 flex flex-col gap-2">
        {DOCUMENT_IDS.map((id) => {
          const on = Boolean(ticked?.[id]);
          const text = <span className="text-sm leading-relaxed text-ink">{t(DOCUMENTS[id])}</span>;
          if (!interactive) {
            return (
              <li key={id} className="flex items-start gap-3 rounded-xl border border-line-soft bg-white p-3.5">
                <span aria-hidden="true" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand" />
                {text}
              </li>
            );
          }
          return (
            <li key={id}>
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
                  on ? "border-brand bg-brand-soft/50" : "border-line-soft bg-white hover:border-line"
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => onToggle?.(id, e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#B45309]"
                />
                {text}
              </label>
            </li>
          );
        })}
      </ul>

      {interactive && missing > 0 && (
        <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          {t("docs.gate", { n: missing })}
        </p>
      )}
      <p className="mt-4 text-xs leading-relaxed text-muted">{t("docs.note")}</p>
    </section>
  );
}
