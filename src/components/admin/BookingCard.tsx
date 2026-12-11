"use client";

import { useState } from "react";
import { Phone } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { BOOKING_STATUSES, getSlot, PACKAGE_PRICE, type BookingStatus } from "@/lib/catalog";
import { ApiError, patchJson } from "@/lib/client-api";
import type { Booking } from "@/lib/booking";
import { formatRupees, formatYmd } from "@/lib/time";

interface Props {
  booking: Booking;
  onUpdated: (booking: Booking) => void;
  onError: (message: string | null) => void;
}

const STATUS_STYLE: Record<BookingStatus, string> = {
  NEW_PENDING_CALL: "border-amber-300 bg-amber-100 text-amber-900",
  CONFIRMED_ADVANCE_PAID: "border-green-300 bg-green-100 text-green-900",
  ARRIVED_COMPLETED: "border-stone-300 bg-stone-200 text-stone-800",
  CANCELLED: "border-red-300 bg-red-100 text-red-900",
};

export function BookingCard({ booking, onUpdated, onError }: Props) {
  const { t, tError, lang } = useLanguage();
  const [advance, setAdvance] = useState(String(booking.advancePaid));
  const [notes, setNotes] = useState(booking.coordinatorNotes);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const slot = getSlot(booking.arrivalSlot);
  const hasRoomInquiry = booking.addOns.includes("janki_niwas_room");
  const packageTotal = PACKAGE_PRICE[booking.packageId];

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    setSaved(false);
    onError(null);
    try {
      const res = await patchJson<{ booking: Booking }>(
        `/api/admin/bookings/${encodeURIComponent(booking.bookingId)}`,
        body,
      );
      onUpdated(res.booking);
      setAdvance(String(res.booking.advancePaid));
      setNotes(res.booking.coordinatorNotes);
      setSaved(true);
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 shadow-sm">
      {/* Header: ID + status */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-base font-bold tracking-wide text-ink">{booking.bookingId}</span>
        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${STATUS_STYLE[booking.status]}`}>
          {t(`status.${booking.status}`)}
        </span>
      </header>

      {/* Arrival */}
      <div className="rounded-xl bg-stone-50 px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("admin.arrival")}</p>
        <p className="text-lg font-bold text-ink">
          {formatYmd(booking.arrivalDate, lang)} · {slot.label}
        </p>
      </div>

      {/* Booker with one-tap call */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("admin.booker")}</p>
          <p className="truncate text-lg font-bold text-ink">{booking.bookerName}</p>
          <p className="font-mono text-sm text-muted">+91 {booking.phone}</p>
          <p
            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-bold ${
              booking.phoneVerified ? "bg-green-100 text-green-900" : "bg-amber-100 text-amber-900"
            }`}
          >
            {t(booking.phoneVerified ? "admin.phoneVerified" : "admin.phoneUnverified")}
          </p>
        </div>
        <a
          href={`tel:+91${booking.phone}`}
          className="flex min-h-14 shrink-0 items-center gap-2 rounded-xl bg-green-700 px-5 text-base font-bold text-white shadow-sm active:bg-green-800"
        >
          <Phone className="h-5 w-5" aria-hidden="true" />
          {t("admin.call")}
        </a>
      </div>

      {/* Deceased, package, add-ons */}
      <dl className="grid grid-cols-1 gap-3 text-sm">
        <div>
          <dt className="font-semibold text-muted">{t("admin.deceased")}</dt>
          <dd className="text-base text-ink">
            {booking.deceasedName} · {booking.deceasedAge} · {t(`gender.${booking.deceasedGender}`)}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-muted">{t("admin.package")}</dt>
          <dd className="text-base text-ink">
            {t(`pkg.${booking.packageId}.name`)} ({formatRupees(packageTotal, lang)})
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-muted">{t("admin.addOns")}</dt>
          <dd className="text-base text-ink">
            {booking.addOns.length === 0
              ? t("admin.none")
              : booking.addOns.map((id) => t(`addon.${id}.name`)).join(", ")}
          </dd>
        </div>
        {hasRoomInquiry && (
          <div className="rounded-lg bg-brand-soft px-3 py-2 font-semibold text-ink">{t("admin.roomRequested")}</div>
        )}
        <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
          <dt className="font-semibold text-muted">{t("admin.total")}</dt>
          <dd className="text-xl font-bold text-ink">{formatRupees(booking.estimatedTotal, lang)}</dd>
        </div>
      </dl>

      {/* Advance + notes */}
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
          {t("admin.advancePaid")}
          <input
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={advance}
            onChange={(e) => {
              setAdvance(e.target.value);
              setSaved(false);
            }}
            className="min-h-12 rounded-xl border-2 border-line px-4 text-lg text-ink focus:border-brand focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
          {t("admin.notes")}
          <textarea
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setSaved(false);
            }}
            className="rounded-xl border-2 border-line px-4 py-2 text-base text-ink focus:border-brand focus:outline-none"
          />
        </label>
        <div className="flex items-center justify-end gap-3">
          {saved && <span className="text-sm font-semibold text-green-700">{t("admin.saved")}</span>}
          <button
            type="button"
            disabled={busy}
            onClick={() => save({ advancePaid: Number(advance) || 0, coordinatorNotes: notes })}
            className="min-h-12 rounded-xl border-2 border-ink bg-white px-5 text-base font-bold text-ink disabled:opacity-50"
          >
            {t("admin.save")}
          </button>
        </div>
      </div>

      {/* Status quick actions */}
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-muted">{t("admin.setStatus")}</p>
        <div className="grid grid-cols-2 gap-2">
          {BOOKING_STATUSES.map((s) => {
            const active = booking.status === s;
            return (
              <button
                key={s}
                type="button"
                disabled={busy || active}
                aria-pressed={active}
                onClick={() => save({ status: s })}
                className={`min-h-12 rounded-xl border-2 px-2 text-sm font-bold leading-tight transition-colors disabled:cursor-default ${
                  active ? STATUS_STYLE[s] : "border-line bg-white text-ink active:bg-stone-100"
                } ${s === "CANCELLED" && !active ? "text-red-700" : ""}`}
              >
                {t(`status.${s}`)}
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-xs text-muted">
        {t("admin.created")}: {new Date(booking.createdAt).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata" })}
      </p>
    </article>
  );
}
