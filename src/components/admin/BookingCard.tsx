"use client";

import { useState, type ReactNode } from "react";
import { Copy, Phone, ShieldCheck, ShieldAlert, Trash2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { MoneyPanel } from "@/components/admin/MoneyPanel";
import { MessagesPanel } from "@/components/admin/MessagesPanel";
import { ServicesPanel } from "@/components/admin/ServicesPanel";
import { useCoordinatorAction } from "@/components/admin/use-coordinator-action";
import { BOOKING_STATUSES, getSlot, PACKAGE_PRICE, type BookingStatus } from "@/lib/catalog";
import { patchJson, postJson } from "@/lib/client-api";
import type { Booking } from "@/lib/booking";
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
  DISCUSSING_WITH_FAMILY: "bg-sky-50 text-sky-800 ring-sky-200",
  CONFIRMED_ADVANCE_PAID: "bg-green-50 text-green-800 ring-green-200",
  ARRIVED_COMPLETED: "bg-stone-100 text-stone-700 ring-stone-200",
  CANCELLED: "bg-red-50 text-red-800 ring-red-200",
};

const STATUS_ACCENT: Record<BookingStatus, string> = {
  NEW_PENDING_CALL: "border-l-amber-400",
  DISCUSSING_WITH_FAMILY: "border-l-sky-500",
  CONFIRMED_ADVANCE_PAID: "border-l-green-600",
  ARRIVED_COMPLETED: "border-l-stone-400",
  CANCELLED: "border-l-red-500",
};

const STATUS_ACTIVE: Record<BookingStatus, string> = {
  NEW_PENDING_CALL: "bg-amber-500 text-white border-amber-500",
  DISCUSSING_WITH_FAMILY: "bg-sky-600 text-white border-sky-600",
  CONFIRMED_ADVANCE_PAID: "bg-green-600 text-white border-green-600",
  ARRIVED_COMPLETED: "bg-stone-600 text-white border-stone-600",
  CANCELLED: "bg-red-600 text-white border-red-600",
};

export function BookingCard({ booking, onUpdated, onError, onRequestCancel, onRequestRemove }: Props) {
  const { t, tError, lang } = useLanguage();
  const { busy, run } = useCoordinatorAction(onUpdated, onError);
  const [notes, setNotes] = useState(booking.coordinatorNotes);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [decisionNote, setDecisionNote] = useState("");
  const [confirmApprove, setConfirmApprove] = useState(false);

  const slot = getSlot(booking.arrivalSlot);
  const dirty = notes !== booking.coordinatorNotes;
  const path = `/api/admin/bookings/${encodeURIComponent(booking.bookingId)}`;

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

  /** Approve cancels the booking; decline keeps it open. Either way the family's request is cleared. */
  function decideCancellation(decision: "approve" | "decline") {
    return run(
      () => postJson<{ booking: Booking }>(`${path}/cancel-request`, { decision, note: decisionNote.trim() }),
      () => {
        setDecisionNote("");
        setConfirmApprove(false);
      },
    );
  }

  const label = "text-[11px] font-medium uppercase tracking-wide text-muted";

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
            <p className={`mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium ${booking.phoneVerified ? "text-green-700" : "text-amber-700"}`}>
              {booking.phoneVerified ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />}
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
              {t(`pkg.${booking.packageId}.name`)} <span className="text-muted">({formatRupees(PACKAGE_PRICE[booking.packageId], lang)})</span>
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

        {/* The family has asked to cancel: the coordinator decides here */}
        {booking.cancelRequest && (
          <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-semibold text-amber-900">{t("cancelReq.adminTitle")}</p>
            <p className="text-sm text-ink">{t(`cancelReq.reason.${booking.cancelRequest.reason}`)}</p>
            {booking.cancelRequest.note && <p className="whitespace-pre-line text-sm text-ink">{booking.cancelRequest.note}</p>}
            <p className="text-[11px] text-muted">{t("cancelReq.adminHint")}</p>
            <label className="flex flex-col gap-1.5">
              <span className={label}>{t("cancelReq.decisionNote")}</span>
              <textarea rows={2} maxLength={500} value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} className="field min-h-11 resize-y py-2.5" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => decideCancellation("decline")} className="btn btn-secondary min-h-10 text-xs">
                {t("cancelReq.decline")}
              </button>
              {confirmApprove ? (
                <button type="button" disabled={busy} onClick={() => decideCancellation("approve")} className="btn bg-danger min-h-10 text-xs text-white hover:bg-red-800">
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
                  onClick={() => (s === "CANCELLED" ? onRequestCancel(booking) : run(() => patchJson(path, { status: s })))}
                  className={`rounded-full border px-3 py-1.5 text-center text-xs font-medium transition-colors disabled:cursor-default ${active ? STATUS_ACTIVE[s] : "border-line bg-white text-ink hover:bg-stone-50"}`}
                >
                  {t(`status.${s}`)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Money */}
        <Section title={t("admin.section.money")} label={label}>
          <MoneyPanel booking={booking} onUpdated={onUpdated} onError={onError} />
        </Section>

        {/* Services and other needs */}
        <Section title={t("admin.section.services")} label={label}>
          <ServicesPanel booking={booking} onUpdated={onUpdated} onError={onError} />
        </Section>

        {/* Messages, history, replies */}
        <details className="group rounded-xl border border-line-soft p-4">
          <summary className={`${label} cursor-pointer list-none`}>{t("admin.section.messages")}</summary>
          <div className="mt-4">
            <MessagesPanel bookingId={booking.bookingId} onError={onError} />
          </div>
        </details>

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
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-4">
          <button type="button" onClick={copyStatusLink} className="btn btn-secondary min-h-10 px-3 text-xs">
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {copied ? t("admin.copied") : t("admin.copyLink")}
          </button>
          <div className="flex items-center gap-2">
            {saved && !dirty && <span className="text-xs font-medium text-green-700">{t("admin.saved")}</span>}
            <button type="button" onClick={() => onRequestRemove(booking)} disabled={busy} className="btn btn-danger min-h-10 px-3 text-xs">
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("admin.delete")}
            </button>
            <button
              type="button"
              disabled={busy || !dirty}
              onClick={() => run(() => patchJson(path, { coordinatorNotes: notes }), () => setSaved(true))}
              className="btn btn-primary min-h-10 px-4 text-xs"
            >
              {t("admin.save")}
            </button>
          </div>
        </footer>
      </div>
    </article>
  );
}

function Section({ title, label, children }: { title: string; label: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <p className={label}>{title}</p>
      {children}
    </section>
  );
}
