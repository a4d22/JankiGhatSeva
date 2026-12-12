"use client";

import { useState } from "react";
import { Copy, Phone, ShieldCheck, ShieldAlert, Trash2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { ServiceLine } from "@/components/booking/ServiceLine";
import { BOOKING_STATUSES, getSlot, PACKAGE_PRICE, SERVICE_PATHS, type BookingStatus, type ServiceKind } from "@/lib/catalog";
import { ApiError, patchJson, postJson } from "@/lib/client-api";
import { amountPaid, balanceOf, type Booking } from "@/lib/booking";
import { formatRupees, formatYmd } from "@/lib/time";

interface Props {
  booking: Booking;
  onUpdated: (booking: Booking) => void;
  onError: (message: string | null) => void;
  onRequestCancel: (booking: Booking) => void;
  onRequestRemove: (booking: Booking) => void;
}

const STATUS_PILL: Record<BookingStatus, string> = {
  NEW_PENDING_CALL: "bg-amber-50 text-amber-800 ring-amber-200",
  CONFIRMED_ADVANCE_PAID: "bg-green-50 text-green-800 ring-green-200",
  ARRIVED_COMPLETED: "bg-stone-100 text-stone-700 ring-stone-200",
  CANCELLED: "bg-red-50 text-red-800 ring-red-200",
};

const STATUS_ACCENT: Record<BookingStatus, string> = {
  NEW_PENDING_CALL: "border-l-amber-400",
  CONFIRMED_ADVANCE_PAID: "border-l-green-600",
  ARRIVED_COMPLETED: "border-l-stone-400",
  CANCELLED: "border-l-red-500",
};

const STATUS_ACTIVE: Record<BookingStatus, string> = {
  NEW_PENDING_CALL: "bg-amber-500 text-white border-amber-500",
  CONFIRMED_ADVANCE_PAID: "bg-green-600 text-white border-green-600",
  ARRIVED_COMPLETED: "bg-stone-600 text-white border-stone-600",
  CANCELLED: "bg-red-600 text-white border-red-600",
};

export function BookingCard({ booking, onUpdated, onError, onRequestCancel, onRequestRemove }: Props) {
  const { t, tError, lang } = useLanguage();
  const [notes, setNotes] = useState(booking.coordinatorNotes);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [decisionNote, setDecisionNote] = useState("");
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [estimateAmount, setEstimateAmount] = useState(String(booking.currentEstimate));
  const [estimateNote, setEstimateNote] = useState("");

  const slot = getSlot(booking.arrivalSlot);
  const paid = amountPaid(booking.payments);
  const balance = balanceOf(booking);
  const dirty = notes !== booking.coordinatorNotes;
  const paymentValue = Number(paymentAmount);
  const paymentValid =
    paymentAmount.trim() !== "" &&
    Number.isInteger(paymentValue) &&
    paymentValue !== 0 &&
    (paymentValue > 0 || paymentNote.trim().length > 0);
  const estimateValue = Number(estimateAmount);
  const estimateValid =
    estimateAmount.trim() !== "" &&
    Number.isInteger(estimateValue) &&
    estimateValue >= 0 &&
    estimateNote.trim().length > 0;

  /** Runs one coordinator action and shows the updated booking. */
  async function run(action: () => Promise<{ booking: Booking }>, after?: () => void) {
    setBusy(true);
    setSaved(false);
    onError(null);
    try {
      const res = await action();
      onUpdated(res.booking);
      setNotes(res.booking.coordinatorNotes);
      after?.();
      setSaved(true);
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setBusy(false);
    }
  }

  const path = `/api/admin/bookings/${encodeURIComponent(booking.bookingId)}`;

  function savePatch(body: Record<string, unknown>) {
    return run(() => patchJson<{ booking: Booking }>(path, body));
  }

  function recordPayment() {
    return run(
      () => postJson<{ booking: Booking }>(`${path}/payments`, { amount: paymentValue, note: paymentNote.trim() }),
      () => {
        setPaymentAmount("");
        setPaymentNote("");
      },
    );
  }

  function reviseEstimate() {
    return run(
      () => postJson<{ booking: Booking }>(`${path}/estimate`, { amount: estimateValue, note: estimateNote.trim() }),
      () => setEstimateNote(""),
    );
  }

  function decideService(kind: ServiceKind, status: "CONFIRMED" | "DECLINED") {
    return run(() => postJson<{ booking: Booking }>(`${path}/services/${SERVICE_PATHS[kind]}`, { status }));
  }

  /** Approve cancels the booking; decline keeps it open. Either way the family's request is cleared. */
  async function decide(decision: "approve" | "decline") {
    setBusy(true);
    onError(null);
    try {
      const res = await postJson<{ booking: Booking }>(`${path}/cancel-request`, { decision, note: decisionNote.trim() });
      onUpdated(res.booking);
      setDecisionNote("");
      setConfirmApprove(false);
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setBusy(false);
    }
  }

  async function copyStatusLink() {
    const link = `${window.location.origin}/track?booking=${encodeURIComponent(booking.bookingId)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onError(tError("generic"));
    }
  }

  const label = "text-[11px] font-medium uppercase tracking-wide text-muted";
  const numberInput = "field min-h-11";

  return (
    <article className={`card overflow-hidden border-l-4 ${STATUS_ACCENT[booking.status]}`}>
      <div className="flex flex-col gap-5 p-5">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-sm font-semibold tracking-wide text-ink">{booking.bookingId}</p>
            <p className="mt-0.5 text-xs text-muted">
              {formatYmd(booking.arrivalDate, lang)} · {slot.label}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-brand-dark">
              {t("admin.received")}:{" "}
              {new Date(booking.createdAt).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
                timeZone: "Asia/Kolkata",
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${STATUS_PILL[booking.status]}`}>
            {t(`status.${booking.status}`)}
          </span>
        </header>

        {/* Booker + call */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 p-3.5">
          <div className="min-w-0">
            <p className={label}>{t("admin.booker")}</p>
            <p className="truncate text-sm font-semibold text-ink">{booking.bookerName}</p>
            <p className="font-mono text-xs text-muted">+91 {booking.phone}</p>
            <p
              className={`mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium ${
                booking.phoneVerified ? "text-green-700" : "text-amber-700"
              }`}
            >
              {booking.phoneVerified ? (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {t(booking.phoneVerified ? "admin.phoneVerified" : "admin.phoneUnverified")}
            </p>
          </div>
          <a href={`tel:+91${booking.phone}`} className="btn shrink-0 bg-green-700 px-4 text-white hover:bg-green-800">
            <Phone className="h-4 w-4" aria-hidden="true" />
            {t("admin.call")}
          </a>
        </div>

        {/* Details */}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
          <div className="col-span-2">
            <dt className={label}>{t("admin.deceased")}</dt>
            <dd className="mt-0.5 text-ink">
              {booking.deceasedName} · {booking.deceasedAge} · {t(`gender.${booking.deceasedGender}`)}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className={label}>{t("admin.package")}</dt>
            <dd className="mt-0.5 text-ink">
              {t(`pkg.${booking.packageId}.name`)}{" "}
              <span className="text-muted">({formatRupees(PACKAGE_PRICE[booking.packageId], lang)})</span>
            </dd>
          </div>
          <div className="col-span-2">
            <dt className={label}>{t("admin.addOns")}</dt>
            <dd className="mt-0.5 text-ink">
              {booking.addOns.length === 0 ? t("admin.none") : booking.addOns.map((id) => t(`addon.${id}.name`)).join(", ")}
            </dd>
          </div>
          {booking.email && (
            <div className="col-span-2">
              <dt className={label}>{t("step2.email")}</dt>
              <dd className="mt-0.5 break-all text-ink">{booking.email}</dd>
            </div>
          )}
        </dl>

        {/* Seating / stay and transport requests (no prices shown; the coordinator discusses them) */}
        <div className="flex flex-col gap-3">
          <p className={label}>{t("svc.requestedTitle")}</p>
          {booking.services.length === 0 ? (
            <p className="text-sm text-muted">{t("admin.none")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {booking.services.map((service) => (
                <li key={service.kind} className="flex flex-col gap-2 rounded-xl border border-line-soft p-3.5">
                  <ServiceLine service={service} showStatus />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || service.status === "CONFIRMED"}
                      onClick={() => decideService(service.kind, "CONFIRMED")}
                      className="btn btn-secondary min-h-9 flex-1 text-xs"
                    >
                      {t("admin.services.confirm")}
                    </button>
                    <button
                      type="button"
                      disabled={busy || service.status === "DECLINED"}
                      onClick={() => decideService(service.kind, "DECLINED")}
                      className="btn btn-secondary min-h-9 flex-1 text-xs"
                    >
                      {t("admin.services.decline")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {booking.specialRequests && (
            <div className="rounded-lg bg-stone-50 px-3 py-2">
              <p className={label}>{t("svc.otherTitle")}</p>
              <p className="mt-0.5 whitespace-pre-line text-sm text-ink">{booking.specialRequests}</p>
            </div>
          )}
        </div>

        {/* Money: estimate, payments, balance */}
        <div className="flex flex-col gap-4 rounded-xl border border-line-soft p-4">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className={label}>{t("admin.money.original")}</dt>
              <dd className="mt-0.5 text-ink">{formatRupees(booking.estimatedTotal, lang)}</dd>
            </div>
            <div>
              <dt className={label}>{t("admin.money.current")}</dt>
              <dd className="mt-0.5 font-semibold text-ink">{formatRupees(booking.currentEstimate, lang)}</dd>
            </div>
            <div>
              <dt className={label}>{t("admin.money.paid")}</dt>
              <dd className="mt-0.5 text-ink">{formatRupees(paid, lang)}</dd>
            </div>
            <div>
              <dt className={label}>
                {balance > 0 ? t("admin.money.balance") : balance < 0 ? t("admin.money.refund") : t("admin.money.paidInFull")}
              </dt>
              <dd className="mt-0.5 font-semibold text-ink">{formatRupees(Math.abs(balance), lang)}</dd>
            </div>
          </dl>

          {booking.payments.length > 0 && (
            <ul className="flex flex-col gap-1.5 border-t border-line-soft pt-3 text-xs text-muted">
              {booking.payments.map((p, i) => (
                <li key={`${p.at}-${i}`} className="flex flex-wrap justify-between gap-2">
                  <span>
                    {new Date(p.at).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                  <span className={p.amount < 0 ? "font-semibold text-red-700" : "font-semibold text-ink"}>
                    {formatRupees(p.amount, lang)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {/* Record a payment (negative = correction, note required) */}
          <div className="flex flex-col gap-2 border-t border-line-soft pt-3">
            <p className={label}>{t("admin.payment.title")}</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="numeric"
                step={1}
                value={paymentAmount}
                placeholder={t("admin.payment.amount")}
                aria-label={t("admin.payment.amount")}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className={numberInput}
              />
              <input
                type="text"
                value={paymentNote}
                placeholder={t("admin.payment.note")}
                aria-label={t("admin.payment.note")}
                maxLength={500}
                onChange={(e) => setPaymentNote(e.target.value)}
                className={numberInput}
              />
            </div>
            <p className="text-[11px] text-muted">{t("admin.payment.hint")}</p>
            <button type="button" disabled={busy || !paymentValid} onClick={recordPayment} className="btn btn-secondary min-h-10 text-xs">
              {t("admin.payment.record")}
            </button>
          </div>

          {/* Revise the estimate after discussion (note required, shown to the family) */}
          <div className="flex flex-col gap-2 border-t border-line-soft pt-3">
            <p className={label}>{t("admin.estimate.title")}</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={estimateAmount}
                aria-label={t("admin.estimate.amount")}
                onChange={(e) => setEstimateAmount(e.target.value)}
                className={numberInput}
              />
              <input
                type="text"
                value={estimateNote}
                placeholder={t("admin.estimate.note")}
                aria-label={t("admin.estimate.note")}
                maxLength={500}
                onChange={(e) => setEstimateNote(e.target.value)}
                className={numberInput}
              />
            </div>
            <p className="text-[11px] text-muted">{t("admin.estimate.hint")}</p>
            <button type="button" disabled={busy || !estimateValid} onClick={reviseEstimate} className="btn btn-secondary min-h-10 text-xs">
              {t("admin.estimate.revise")}
            </button>
          </div>
        </div>

        {/* The family has asked to cancel: the coordinator decides here */}
        {booking.cancelRequest && (
          <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-semibold text-amber-900">{t("cancelReq.adminTitle")}</p>
            <p className="text-sm text-ink">{t(`cancelReq.reason.${booking.cancelRequest.reason}`)}</p>
            {booking.cancelRequest.note && (
              <p className="whitespace-pre-line text-sm text-ink">{booking.cancelRequest.note}</p>
            )}
            <p className="text-[11px] text-muted">{t("cancelReq.adminHint")}</p>
            <label className="flex flex-col gap-1.5">
              <span className={label}>{t("cancelReq.decisionNote")}</span>
              <textarea
                rows={2}
                maxLength={500}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                className="field min-h-11 resize-y py-2.5"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => decide("decline")} className="btn btn-secondary min-h-10 text-xs">
                {t("cancelReq.decline")}
              </button>
              {confirmApprove ? (
                <button type="button" disabled={busy} onClick={() => decide("approve")} className="btn bg-danger min-h-10 text-xs text-white hover:bg-red-800">
                  {t("cancelReq.approveConfirm")}
                </button>
              ) : (
                <button type="button" disabled={busy} onClick={() => setConfirmApprove(true)} className="btn btn-danger min-h-10 text-xs">
                  {t("cancelReq.approve")}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Status: choosing Cancelled asks for a reason first */}
        <div className="flex flex-col gap-2">
          <p className={label}>{t("admin.setStatus")}</p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {BOOKING_STATUSES.map((s) => {
              const active = booking.status === s;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={busy || active}
                  aria-pressed={active}
                  onClick={() => (s === "CANCELLED" ? onRequestCancel(booking) : savePatch({ status: s }))}
                  className={`rounded-full border px-3 py-1.5 text-center text-xs font-medium transition-colors disabled:cursor-default ${
                    active ? STATUS_ACTIVE[s] : "border-line bg-white text-ink hover:bg-stone-50"
                  }`}
                >
                  {t(`status.${s}`)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Internal notes (never shown to the family) */}
        <label className="flex flex-col gap-1.5">
          <span className={label}>{t("admin.notes")}</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setSaved(false);
            }}
            className="field min-h-11 resize-y py-2.5"
          />
        </label>

        {/* Footer: link, remove, save */}
        <footer className="flex flex-col gap-3 border-t border-line-soft pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={copyStatusLink} className="btn btn-secondary min-h-10 px-3 text-xs">
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {copied ? t("admin.copied") : t("admin.copyLink")}
            </button>
            <div className="flex items-center gap-2">
              {saved && !dirty && <span className="text-xs font-medium text-green-700">{t("admin.saved")}</span>}
              <button
                type="button"
                onClick={() => onRequestRemove(booking)}
                disabled={busy}
                className="btn btn-danger min-h-10 px-3 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t("admin.delete")}
              </button>
              <button
                type="button"
                disabled={busy || !dirty}
                onClick={() => savePatch({ coordinatorNotes: notes })}
                className="btn btn-primary min-h-10 px-4 text-xs"
              >
                {t("admin.save")}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}
