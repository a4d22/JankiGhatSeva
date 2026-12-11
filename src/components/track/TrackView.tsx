"use client";

import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Check, Search } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { SiteHeader } from "@/components/Header";
import { ApiError, postJson } from "@/lib/client-api";
import { getSlot, PACKAGE_PRICE, type AddOnId, type SlotId } from "@/lib/catalog";
import { saveBookingId, useSavedBookingIds } from "@/lib/saved-bookings";
import type { TrackResult } from "@/lib/track";
import { formatRupees, formatYmd } from "@/lib/time";
import { isValidIndianMobile, normalizeIndianMobile } from "@/lib/validation";

const STATUS_STYLE: Record<TrackResult["status"], string> = {
  RECEIVED: "bg-amber-50 text-amber-800 ring-amber-200",
  CONFIRMED: "bg-green-50 text-green-800 ring-green-200",
  COMPLETED: "bg-stone-100 text-stone-700 ring-stone-200",
  CANCELLED: "bg-red-50 text-red-800 ring-red-200",
  REMOVED: "bg-red-50 text-red-800 ring-red-200",
};

export function TrackView() {
  return (
    <>
      <SiteHeader />
      <TrackContent />
    </>
  );
}

function TrackContent() {
  const { t, tError, lang } = useLanguage();
  const params = useSearchParams();
  const saved = useSavedBookingIds();

  const [bookingId, setBookingId] = useState((params.get("booking") ?? "").toUpperCase());
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const phoneNormalized = normalizeIndianMobile(phone);
  const canSubmit = bookingId.trim().length > 0 && isValidIndianMobile(phoneNormalized) && !busy;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await postJson<{ booking: TrackResult }>("/api/track", {
        bookingId: bookingId.trim().toUpperCase(),
        phone: phoneNormalized,
      });
      setResult(res.booking);
    } catch (err) {
      setError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setBusy(false);
    }
  }

  const label = "mb-1.5 block text-xs font-medium text-muted";

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-12 pt-5">
      <section className="card p-5">
        <h2 className="text-lg font-semibold tracking-tight text-ink">{t("track.title")}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">{t("track.sub")}</p>

        <form onSubmit={submit} className="mt-5 flex flex-col gap-4">
          <div>
            <label htmlFor="track-id" className={label}>
              {t("track.id")}
            </label>
            <input
              id="track-id"
              className="field font-mono uppercase"
              placeholder="JGS-2026-XXXX"
              autoComplete="off"
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="track-phone" className={label}>
              {t("track.phone")}
            </label>
            <input
              id="track-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              className="field"
              placeholder="98XXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <button type="submit" disabled={!canSubmit} className="btn btn-primary w-full">
            <Search className="h-4 w-4" aria-hidden="true" />
            {busy ? t("track.checking") : t("track.submit")}
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {error}
          </p>
        )}

        {saved.length > 0 && (
          <div className="mt-5 border-t border-line-soft pt-4">
            <p className="mb-2 text-xs font-medium text-muted">{t("track.savedList")}</p>
            <div className="flex flex-wrap gap-2">
              {saved.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBookingId(id)}
                  className="rounded-full border border-line bg-white px-3 py-1 font-mono text-xs text-ink hover:bg-stone-50"
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {result && <ResultCard result={result} lang={lang} onAnother={() => setResult(null)} />}
    </main>
  );
}

function ResultCard({
  result,
  lang,
  onAnother,
}: {
  result: TrackResult;
  lang: "en" | "hi";
  onAnother: () => void;
}) {
  const { t } = useLanguage();
  const slot = getSlot(result.arrivalSlot as SlotId);
  const isRemoved = result.status === "REMOVED";
  const saved = useSavedBookingIds();
  const alreadySaved = saved.includes(result.bookingId);

  return (
    <section className="card flex flex-col gap-5 p-5" aria-live="polite">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-sm font-semibold text-ink">{result.bookingId}</p>
          <p className="mt-0.5 text-xs text-muted">
            {formatYmd(result.arrivalDate, lang)} · {slot.label}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${STATUS_STYLE[result.status]}`}>
          {t(`status.family.${result.status}`)}
        </span>
      </header>

      {isRemoved && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-800">
          {t("track.removedHint")}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div className="col-span-2">
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("track.package")}</dt>
          <dd className="mt-0.5 text-ink">
            {t(`pkg.${result.packageId}.name`)}{" "}
            <span className="text-muted">({formatRupees(PACKAGE_PRICE[result.packageId], lang)})</span>
          </dd>
        </div>
        {result.addOns.length > 0 && (
          <div className="col-span-2">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("admin.addOns")}</dt>
            <dd className="mt-0.5 text-ink">
              {result.addOns.map((id: AddOnId) => t(`addon.${id}.name`)).join(", ")}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("track.total")}</dt>
          <dd className="mt-0.5 text-base font-semibold text-ink">{formatRupees(result.estimatedTotal, lang)}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("track.advance")}</dt>
          <dd className="mt-0.5 text-base font-semibold text-ink">{formatRupees(result.advancePaid, lang)}</dd>
        </div>
      </dl>

      {result.reason && (
        <div className="rounded-xl bg-stone-50 px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("track.reason")}</p>
          <p className="mt-0.5 text-sm text-ink">{t(`reason.${result.reason}`)}</p>
          {result.note && (
            <>
              <p className="mt-2 text-[11px] font-medium uppercase tracking-wide text-muted">{t("track.note")}</p>
              <p className="mt-0.5 whitespace-pre-line text-sm text-ink">{result.note}</p>
            </>
          )}
        </div>
      )}

      <div>
        <p className="mb-3 text-[11px] font-medium uppercase tracking-wide text-muted">{t("track.history")}</p>
        <ol className="flex flex-col gap-3">
          {result.timeline.map((entry, i) => (
            <li key={`${entry.at}-${i}`} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-ink">
                  {t(`timeline.${entry.kind}`)}
                  {entry.kind === "ADVANCE" && entry.amount !== undefined && (
                    <span className="font-semibold"> · {formatRupees(entry.amount, lang)}</span>
                  )}
                  {entry.reason && <span className="text-muted"> · {t(`reason.${entry.reason}`)}</span>}
                </p>
                {entry.note && <p className="text-xs text-muted">{entry.note}</p>}
                <p className="text-[11px] text-muted">
                  {new Date(entry.at).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
                    timeZone: "Asia/Kolkata",
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-col gap-2 border-t border-line-soft pt-4">
        {!alreadySaved ? (
          <button type="button" onClick={() => saveBookingId(result.bookingId)} className="btn btn-secondary w-full">
            {t("track.save")}
          </button>
        ) : (
          <p className="text-center text-xs font-medium text-green-700">{t("track.saved")}</p>
        )}
        <button type="button" onClick={onAnother} className="btn btn-secondary w-full">
          {t("track.again")}
        </button>
      </div>
    </section>
  );
}
