"use client";

import { useEffect, useState } from "react";
import { Phone, RefreshCw } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { ApiError, getJson, patchJson } from "@/lib/client-api";
import { ENQUIRY_STATUSES, type EnquiryStatus } from "@/lib/catalog";
import { formatYmd } from "@/lib/time";

export interface EnquiryRow {
  id: string;
  at: string;
  status: EnquiryStatus;
  category: "BOOKING_QUERY" | "CHANGE_REQUEST" | "OTHER";
  name: string;
  phone: string;
  message: string;
}

const STATUS_PILL: Record<EnquiryStatus, string> = {
  NEW: "bg-amber-50 text-amber-800 ring-amber-200",
  REPLIED: "bg-sky-50 text-sky-800 ring-sky-200",
  CLOSED: "bg-stone-100 text-stone-700 ring-stone-200",
};

export function EnquiriesPanel({ onError }: { onError: (message: string | null) => void }) {
  const { t, tError, lang } = useLanguage();
  const [rows, setRows] = useState<EnquiryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Loads the inbox on mount. State is only set inside promise callbacks, never synchronously in the effect.
  useEffect(() => {
    let cancelled = false;
    getJson<{ enquiries: EnquiryRow[] }>("/api/admin/enquiries")
      .then((res) => {
        if (cancelled) return;
        setRows(res.enquiries);
        onError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) onError(tError(err instanceof ApiError ? err.code : "generic"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onError, tError]);

  // Manual refresh (event handler, so setting state here is fine).
  function refresh() {
    setLoading(true);
    getJson<{ enquiries: EnquiryRow[] }>("/api/admin/enquiries")
      .then((res) => {
        setRows(res.enquiries);
        onError(null);
      })
      .catch((err: unknown) => onError(tError(err instanceof ApiError ? err.code : "generic")))
      .finally(() => setLoading(false));
  }

  async function setStatus(id: string, status: EnquiryStatus) {
    setBusyId(id);
    onError(null);
    try {
      await patchJson(`/api/admin/enquiries/${encodeURIComponent(id)}`, { status });
      setRows((list) => list.map((r) => (r.id === id ? { ...r, status } : r)));
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-medium text-muted">{rows.length}</p>
        <button type="button" onClick={refresh} className="btn btn-secondary min-h-9 px-3 text-xs" aria-label={t("admin.refresh")}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          {t("admin.refresh")}
        </button>
      </div>

      {!loading && rows.length === 0 && <p className="card px-6 py-12 text-center text-sm text-muted">{t("admin.enq.empty")}</p>}

      {rows.map((r) => (
        <article key={r.id} className="card flex flex-col gap-4 p-5">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-sm font-semibold text-ink">{r.id}</p>
              <p className="mt-0.5 text-xs text-muted">
                {t(`enq.cat.${r.category}`)} · {formatYmd(r.at.slice(0, 10), lang)}
              </p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${STATUS_PILL[r.status]}`}>
              {t(`enq.status.${r.status}`)}
            </span>
          </header>

          <div className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 p-3.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{r.name}</p>
              <p className="font-mono text-xs text-muted">+91 {r.phone}</p>
            </div>
            <a href={`tel:+91${r.phone}`} className="btn shrink-0 bg-green-700 px-4 text-white hover:bg-green-800">
              <Phone className="h-4 w-4" aria-hidden="true" />
              {t("admin.call")}
            </a>
          </div>

          <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{r.message}</p>

          <div className="flex flex-wrap gap-1.5">
            {ENQUIRY_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                disabled={busyId === r.id || r.status === s}
                aria-pressed={r.status === s}
                onClick={() => void setStatus(r.id, s)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-default ${
                  r.status === s ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-stone-50"
                }`}
              >
                {t(`enq.status.${s}`)}
              </button>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}
