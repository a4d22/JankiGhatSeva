"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Check, Search, Send } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { SiteHeader } from "@/components/Header";
import { ChangeList, ServiceLine } from "@/components/booking/ServiceLine";
import { ApiError, postJson } from "@/lib/client-api";
import { FAMILY_CANCEL_REASONS, PACKAGE_PRICE, getSlot, type AddOnId, type EnquiryCategory, type EnquiryStatus, type FamilyCancelReason, type SlotId } from "@/lib/catalog";
import { rememberBooking, useSavedBookings, useSavedEnquiries, type SavedBooking, type SavedEnquiry } from "@/lib/saved-bookings";
import { useHistoryView } from "@/lib/history-view";
import type { TrackResult } from "@/lib/track";
import { formatRupees, formatYmd } from "@/lib/time";
import { isValidIndianMobile, normalizeIndianMobile } from "@/lib/validation";

type View = "track" | "result" | "history-bookings" | "history-enquiries";
const VIEWS: readonly View[] = ["track", "result", "history-bookings", "history-enquiries"];

const STATUS_STYLE: Record<TrackResult["status"], string> = {
  RECEIVED: "bg-amber-50 text-amber-800 ring-amber-200",
  DISCUSSING: "bg-sky-50 text-sky-800 ring-sky-200",
  CONFIRMED: "bg-green-50 text-green-800 ring-green-200",
  COMPLETED: "bg-stone-100 text-stone-700 ring-stone-200",
  CANCELLED: "bg-red-50 text-red-800 ring-red-200",
  REMOVED: "bg-red-50 text-red-800 ring-red-200",
};

const ENQUIRY_STYLE: Record<EnquiryStatus, string> = {
  NEW: "bg-amber-50 text-amber-800 ring-amber-200",
  REPLIED: "bg-sky-50 text-sky-800 ring-sky-200",
  CLOSED: "bg-stone-100 text-stone-700 ring-stone-200",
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
  const { t, tError } = useLanguage();
  const params = useSearchParams();
  const savedBookings = useSavedBookings();

  const [view, go] = useHistoryView<View>("track", VIEWS);
  const [bookingId, setBookingId] = useState((params.get("booking") ?? "").toUpperCase());
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [resultPhone, setResultPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  const phoneNormalized = normalizeIndianMobile(phone);
  const canSubmit = bookingId.trim().length > 0 && isValidIndianMobile(phoneNormalized) && !busy;
  const activeTab = view.startsWith("history") ? "history" : "track";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await postJson<{ booking: TrackResult }>("/api/track", {
        bookingId: bookingId.trim().toUpperCase(),
        phone: phoneNormalized,
      });
      setResult(res.booking);
      setResultPhone(phoneNormalized);
      rememberBooking(res.booking.bookingId, phoneNormalized);
      go("result");
    } catch (err) {
      setError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setBusy(false);
    }
  }

  const label = "mb-1.5 block text-xs font-medium text-muted";

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-12 pt-5">
      {/* Top tabs: Track | My history */}
      <div role="tablist" className="flex rounded-xl bg-stone-100 p-1">
        {(
          [
            ["track", t("tabs.track"), () => go("track")],
            ["history", t("tabs.history"), () => go("history-bookings")],
          ] as const
        ).map(([value, text, onSelect]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={activeTab === value}
            onClick={onSelect}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
              activeTab === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            {text}
          </button>
        ))}
      </div>

      {activeTab === "track" && view !== "result" && (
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
        </section>
      )}

      {activeTab === "track" && view === "result" && result && (
        <ResultCard result={result} phone={resultPhone} />
      )}

      {activeTab === "history" && (
        <>
          <div role="tablist" className="flex rounded-xl border border-line-soft bg-white p-1">
            {(
              [
                ["history-bookings", t("tabs.bookings")],
                ["history-enquiries", t("tabs.enquiries")],
              ] as const
            ).map(([value, text]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={view === value}
                onClick={() => go(value)}
                className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                  view === value ? "bg-brand-soft text-brand-dark" : "text-muted hover:text-ink"
                }`}
              >
                {text}
              </button>
            ))}
          </div>

          {view === "history-bookings" ? (
            <HistoryBookings saved={savedBookings} />
          ) : (
            <HistoryEnquiries />
          )}
        </>
      )}

      {activeTab === "track" && view !== "result" && savedBookings.length > 0 && (
        <p className="px-1 text-center text-xs text-muted">{t("history.hint")}</p>
      )}
    </main>
  );
}

/** Bookings saved on this device. Each one loads its current status from the server. */
function HistoryBookings({ saved }: { saved: SavedBooking[] }) {
  const { t, lang } = useLanguage();
  const [results, setResults] = useState<Record<string, TrackResult | "missing">>({});
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      saved.map((b) =>
        postJson<{ booking: TrackResult }>("/api/track", { bookingId: b.bookingId, phone: b.phone })
          .then((r) => [b.bookingId, r.booking] as const)
          .catch(() => [b.bookingId, "missing" as const] as const),
      ),
    ).then((entries) => {
      if (!cancelled) setResults(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [saved]);

  if (saved.length === 0) {
    return <p className="card px-6 py-10 text-center text-sm text-muted">{t("history.empty")}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {saved.map((b) => {
        const r = results[b.bookingId];
        const open = openId === b.bookingId;
        return (
          <article key={b.bookingId} className="card flex flex-col gap-3 p-4">
            <header className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-ink">{b.bookingId}</p>
                {r && r !== "missing" && (
                  <p className="mt-0.5 text-xs text-muted">
                    {formatYmd(r.arrivalDate, lang)} · {getSlot(r.arrivalSlot as SlotId).label}
                  </p>
                )}
              </div>
              {r === undefined ? (
                <span className="text-xs text-muted">{t("track.checking")}</span>
              ) : r === "missing" ? (
                <span className="text-xs text-muted">{t("err.TRACK_NOT_FOUND")}</span>
              ) : (
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${STATUS_STYLE[r.status]}`}>
                  {t(`status.family.${r.status}`)}
                </span>
              )}
            </header>

            {r && r !== "missing" && (
              <>
                <button type="button" onClick={() => setOpenId(open ? null : b.bookingId)} className="btn btn-secondary w-full text-sm">
                  {open ? t("history.hide") : t("history.view")}
                </button>
                {open && <ResultCard result={r} phone={b.phone} />}
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}

/** Enquiries sent from this device. Only their current status is fetched; contact details are never returned. */
function HistoryEnquiries() {
  const { t, lang } = useLanguage();
  const saved = useSavedEnquiries();
  const [statuses, setStatuses] = useState<Record<string, EnquiryStatus | "UNKNOWN">>({});

  useEffect(() => {
    if (saved.length === 0) return;
    let cancelled = false;
    postJson<{ statuses: Record<string, EnquiryStatus | "UNKNOWN"> }>("/api/enquiries/status", {
      ids: saved.map((e) => e.enquiryId),
    })
      .then((res) => {
        if (!cancelled) setStatuses(res.statuses);
      })
      .catch(() => {
        // Leave statuses empty; the list still shows the enquiries.
      });
    return () => {
      cancelled = true;
    };
  }, [saved]);

  if (saved.length === 0) {
    return <p className="card px-6 py-10 text-center text-sm text-muted">{t("history.emptyEnq")}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {saved.map((e: SavedEnquiry) => {
        const status = statuses[e.enquiryId];
        return (
          <article key={e.enquiryId} className="card flex flex-col gap-3 p-4">
            <header className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-ink">{e.enquiryId}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {t(`enq.cat.${e.category as EnquiryCategory}`)} · {formatYmd(e.at.slice(0, 10), lang)}
                </p>
              </div>
              {status && status !== "UNKNOWN" && (
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${ENQUIRY_STYLE[status]}`}>
                  {t(`enq.status.${status}`)}
                </span>
              )}
            </header>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{e.message}</p>
          </article>
        );
      })}
    </div>
  );
}

function ResultCard({ result, phone }: { result: TrackResult; phone: string }) {
  const { t, tError, lang } = useLanguage();
  const slot = getSlot(result.arrivalSlot as SlotId);
  const isRemoved = result.status === "REMOVED";
  const canAskToCancel = (result.status === "RECEIVED" || result.status === "CONFIRMED") && !isRemoved;

  const [pending, setPending] = useState(Boolean(result.cancelRequestPending));
  const [formOpen, setFormOpen] = useState(false);
  const [reason, setReason] = useState<FamilyCancelReason | "">("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const needsNote = reason === "OTHER";
  const canSend = reason !== "" && (!needsNote || note.trim().length > 0) && !sending;

  async function sendRequest() {
    if (!canSend) return;
    setSending(true);
    setCancelError(null);
    try {
      await postJson("/api/track/cancel-request", {
        bookingId: result.bookingId,
        phone,
        reason,
        note: note.trim(),
      });
      setPending(true);
      setSent(true);
      setFormOpen(false);
    } catch (err) {
      setCancelError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setSending(false);
    }
  }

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

      {pending && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium leading-relaxed text-amber-900">
          {t("cancelReq.pending")}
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
            <dd className="mt-0.5 text-ink">{result.addOns.map((id: AddOnId) => t(`addon.${id}.name`)).join(", ")}</dd>
          </div>
        )}
        <div>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("track.total")}</dt>
          <dd className="mt-0.5 text-base font-semibold text-ink">{formatRupees(result.currentEstimate, lang)}</dd>
          {result.currentEstimate !== result.estimatedTotal && (
            <dd className="mt-0.5 text-xs text-muted">
              {t("track.originalEstimate")}: {formatRupees(result.estimatedTotal, lang)}
            </dd>
          )}
        </div>
        <div>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("track.advance")}</dt>
          <dd className="mt-0.5 text-base font-semibold text-ink">{formatRupees(result.amountPaid, lang)}</dd>
        </div>
        <div className="col-span-2 rounded-xl bg-brand-soft/60 px-4 py-3">
          <dt className="text-[11px] font-medium uppercase tracking-wide text-brand-dark">
            {result.refundDue > 0 ? t("track.refundDue") : result.balance > 0 ? t("track.balance") : t("track.paidInFull")}
          </dt>
          <dd className="mt-0.5 text-lg font-semibold text-ink">{formatRupees(result.refundDue > 0 ? result.refundDue : result.balance, lang)}</dd>
        </div>
      </dl>

      {(result.refunded > 0 || result.retained > 0 || result.refunds.length > 0) && (
        <div className="flex flex-col gap-2 rounded-xl border border-line-soft px-4 py-3 text-sm">
          {result.retained > 0 && (
            <p className="text-xs text-muted">
              {t("track.retained")}: <span className="font-semibold text-ink">{formatRupees(result.retained, lang)}</span>
            </p>
          )}
          {result.refunded > 0 && (
            <p className="text-xs text-muted">
              {t("track.refunded")}: <span className="font-semibold text-ink">{formatRupees(result.refunded, lang)}</span>
            </p>
          )}
          {result.refunds.map((r, i) => (
            <p key={`${r.at}-${i}`} className="text-xs text-muted">
              {formatRupees(r.amount, lang)} · {t(`admin.refund.type.${r.type}`)} · {t("admin.refund.reference")}: {r.reference}
            </p>
          ))}
        </div>
      )}

      {result.services.length > 0 && (
        <div className="rounded-xl border border-line-soft px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("svc.requestedTitle")}</p>
          <ul className="mt-2 flex flex-col gap-3">
            {result.services.map((service) => (
              <ServiceLine key={service.kind} service={service} showStatus />
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-muted">{t("svc.confirmNote")}</p>
        </div>
      )}

      {(result.specialRequests || result.coordinatorUpdate) && (
        <div className="rounded-xl bg-stone-50 px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("svc.otherTitle")}</p>
          {result.specialRequests && <p className="mt-0.5 whitespace-pre-line text-sm text-ink">{result.specialRequests}</p>}
          <p className="mt-2 text-xs font-medium text-brand-dark">{t(`needs.status.${result.otherNeedsStatus}`)}</p>
          {result.coordinatorUpdate && <p className="mt-1 whitespace-pre-line text-sm text-ink">{result.coordinatorUpdate}</p>}
        </div>
      )}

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
                  {(["PAYMENT", "BOOKING_FEE", "PAYMENT_ADJUSTED", "REFUND", "ESTIMATE_REVISED"] as const).includes(entry.kind as "PAYMENT") &&
                    entry.amount !== undefined && <span className="font-semibold"> · {formatRupees(entry.amount, lang)}</span>}
                  {entry.service && <span className="text-muted"> · {t(`svc.kind.${entry.service}`)}</span>}
                  {entry.reason && <span className="text-muted"> · {t(`reason.${entry.reason}`)}</span>}
                </p>
                {entry.note && <p className="whitespace-pre-line text-xs text-muted">{entry.note}</p>}
                {entry.changes && entry.changes.length > 0 && <ChangeList changes={entry.changes} />}
                {entry.reference && (
                  <p className="text-xs text-muted">
                    {t("admin.refund.reference")}: {entry.reference}
                  </p>
                )}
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

      {!isRemoved && <MessageForm bookingId={result.bookingId} phone={phone} />}

      {canAskToCancel && !pending && (
        <div className="flex flex-col gap-3 border-t border-line-soft pt-4">
          {!formOpen ? (
            <button type="button" onClick={() => setFormOpen(true)} className="btn btn-danger w-full">
              {t("cancelReq.button")}
            </button>
          ) : (
            <div className="flex flex-col gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">{t("cancelReq.title")}</p>
                <p className="mt-1 text-xs text-muted">{t("cancelReq.sub")}</p>
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">{t("cancelReq.title")}</legend>
                {FAMILY_CANCEL_REASONS.map((code) => (
                  <label
                    key={code}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm ${
                      reason === code ? "border-brand bg-brand-soft/50 text-ink" : "border-line-soft bg-white text-ink"
                    }`}
                  >
                    <input
                      type="radio"
                      name="cancel-reason"
                      value={code}
                      checked={reason === code}
                      onChange={() => setReason(code)}
                      className="h-4 w-4 accent-[#B45309]"
                    />
                    {t(`cancelReq.reason.${code}`)}
                  </label>
                ))}
              </fieldset>
              {needsNote && (
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted">{t("cancelReq.noteLabel")}</span>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="field min-h-20 resize-y py-2.5"
                  />
                </label>
              )}
              {cancelError && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                  {cancelError}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setFormOpen(false)} disabled={sending} className="btn btn-secondary">
                  {t("admin.cancel")}
                </button>
                <button type="button" onClick={sendRequest} disabled={!canSend} className="btn btn-danger">
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {sending ? t("admin.deleting") : t("cancelReq.submit")}
                </button>
              </div>
            </div>
          )}
          {sent && !pending && <p className="text-xs font-medium text-green-700">{t("cancelReq.sent")}</p>}
        </div>
      )}

      <p className="text-center text-xs font-medium text-green-700">{t("track.saved")}</p>
    </section>
  );
}

/** Family message or change request on their booking. The coordinator reads it and replies or updates the booking. */
function MessageForm({ bookingId, phone }: { bookingId: string; phone: string }) {
  const { t, tError } = useLanguage();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await postJson("/api/track/comment", { bookingId, phone, text: text.trim() });
      setText("");
      setSent(true);
    } catch (err) {
      setError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line-soft pt-4">
      <p className="text-sm font-semibold text-ink">{t("msg.title")}</p>
      <p className="text-xs leading-relaxed text-muted">{t("msg.sub")}</p>
      <textarea
        rows={3}
        maxLength={1000}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setSent(false);
        }}
        aria-label={t("msg.title")}
        className="field min-h-20 resize-y py-2.5"
      />
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {error}
        </p>
      )}
      {sent && <p className="text-xs font-medium text-green-700">{t("msg.sent")}</p>}
      <button type="button" disabled={busy || text.trim().length === 0} onClick={send} className="btn btn-secondary w-full">
        <Send className="h-4 w-4" aria-hidden="true" />
        {t("msg.send")}
      </button>
    </div>
  );
}
