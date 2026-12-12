"use client";

import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { useCoordinatorAction } from "@/components/admin/use-coordinator-action";
import { NON_REFUNDABLE_BOOKING_FEE, type RefundType } from "@/lib/catalog";
import { postJson } from "@/lib/client-api";
import { refundableLeft, settlement, type Booking } from "@/lib/booking";
import { formatRupees } from "@/lib/time";

interface Props {
  booking: Booking;
  onUpdated: (booking: Booking) => void;
  onError: (message: string | null) => void;
}

const LABEL = "text-[11px] font-medium uppercase tracking-wide text-muted";
const FIELD = "field min-h-11";

/** Estimate, payments, refunds and balance. Every change is appended to the log and shown to the family. */
export function MoneyPanel({ booking, onUpdated, onError }: Props) {
  const { t, lang } = useLanguage();
  const { busy, run } = useCoordinatorAction(onUpdated, onError);
  const money = settlement(booking);
  const refundable = refundableLeft(booking);
  const path = `/api/admin/bookings/${encodeURIComponent(booking.bookingId)}`;

  // Payment form
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");
  const [isFee, setIsFee] = useState(false);
  const payValue = Number(payAmount);
  const payValid =
    payAmount.trim() !== "" &&
    Number.isInteger(payValue) &&
    payValue !== 0 &&
    (payValue > 0 || payNote.trim().length > 0) &&
    !(isFee && payValue < 0);

  // Refund form
  const [refundType, setRefundType] = useState<RefundType>("FULL");
  const [refundAmount, setRefundAmount] = useState("");
  const [reference, setReference] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const refundValue = refundType === "FULL" ? refundable : Number(refundAmount);
  const refundValid =
    reference.trim().length > 0 &&
    refundValue > 0 &&
    refundValue <= refundable &&
    Number.isInteger(refundValue);

  // Estimate form
  const [estimate, setEstimate] = useState(String(booking.currentEstimate));
  const [estimateNote, setEstimateNote] = useState("");
  const estimateValue = Number(estimate);
  const estimateValid = estimate.trim() !== "" && Number.isInteger(estimateValue) && estimateValue >= 0 && estimateNote.trim().length > 0;

  const rows: { label: string; value: number; strong?: boolean }[] = [
    { label: t("admin.money.original"), value: booking.estimatedTotal },
    { label: t("admin.money.current"), value: booking.currentEstimate, strong: true },
    { label: t("admin.money.received"), value: money.received },
    { label: t("admin.money.refunded"), value: money.refunded },
    { label: t("admin.money.retained"), value: money.retained },
  ];

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line-soft p-4">
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className={LABEL}>{r.label}</dt>
            <dd className={`mt-0.5 ${r.strong ? "font-semibold" : ""} text-ink`}>{formatRupees(r.value, lang)}</dd>
          </div>
        ))}
        <div className="col-span-2 rounded-lg bg-brand-soft/60 px-3 py-2">
          <dt className={LABEL}>{money.refundDue > 0 ? t("admin.money.refundDue") : t("admin.money.balance")}</dt>
          <dd className="mt-0.5 text-lg font-semibold text-ink">
            {formatRupees(money.refundDue > 0 ? money.refundDue : money.balance, lang)}
          </dd>
        </div>
      </dl>

      {booking.payments.length > 0 && (
        <ul className="flex flex-col gap-1.5 border-t border-line-soft pt-3 text-xs text-muted">
          {booking.payments.map((p, i) => (
            <li key={`${p.at}-${i}`} className="flex flex-wrap justify-between gap-2">
              <span>
                {new Date(p.at).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
                {p.nonRefundable ? ` · ${t("admin.payment.feeTag")}` : ""}
                {p.note ? ` · ${p.note}` : ""}
              </span>
              <span className={p.amount < 0 ? "font-semibold text-red-700" : "font-semibold text-ink"}>{formatRupees(p.amount, lang)}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Payment received */}
      <div className="flex flex-col gap-2 border-t border-line-soft pt-3">
        <p className={LABEL}>{t("admin.payment.title")}</p>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" inputMode="numeric" step={1} value={payAmount} placeholder={t("admin.payment.amount")} aria-label={t("admin.payment.amount")} onChange={(e) => setPayAmount(e.target.value)} className={FIELD} />
          <input type="text" value={payNote} placeholder={t("admin.payment.note")} aria-label={t("admin.payment.note")} maxLength={500} onChange={(e) => setPayNote(e.target.value)} className={FIELD} />
        </div>
        <label className="flex items-center gap-2 text-xs text-ink">
          <input type="checkbox" checked={isFee} onChange={(e) => setIsFee(e.target.checked)} className="h-4 w-4 accent-[#B45309]" />
          {t("admin.payment.fee", { amount: NON_REFUNDABLE_BOOKING_FEE })}
        </label>
        <p className="text-[11px] text-muted">{t("admin.payment.hint")}</p>
        <button
          type="button"
          disabled={busy || !payValid}
          onClick={() =>
            run(
              () => postJson(`${path}/payments`, { amount: payValue, note: payNote.trim(), nonRefundable: isFee }),
              () => {
                setPayAmount("");
                setPayNote("");
                setIsFee(false);
              },
            )
          }
          className="btn btn-secondary min-h-10 text-xs"
        >
          {t("admin.payment.record")}
        </button>
      </div>

      {/* Refund paid to the family */}
      <div className="flex flex-col gap-2 border-t border-line-soft pt-3">
        <p className={LABEL}>{t("admin.refund.title")}</p>
        <p className="text-xs text-muted">{t("admin.refund.refundable", { amount: formatRupees(refundable, lang) })}</p>
        <div role="radiogroup" aria-label={t("admin.refund.title")} className="grid grid-cols-2 gap-2">
          {(["FULL", "PARTIAL"] as const).map((type) => (
            <label key={type} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs ${refundType === type ? "border-brand bg-brand-soft/50" : "border-line-soft"}`}>
              <input type="radio" name={`refund-${booking.bookingId}`} checked={refundType === type} onChange={() => setRefundType(type)} className="h-4 w-4 accent-[#B45309]" />
              {t(`admin.refund.type.${type}`)}
            </label>
          ))}
        </div>
        {refundType === "PARTIAL" && (
          <input type="number" inputMode="numeric" min={1} step={1} value={refundAmount} placeholder={t("admin.refund.amount")} aria-label={t("admin.refund.amount")} onChange={(e) => setRefundAmount(e.target.value)} className={FIELD} />
        )}
        <input type="text" value={reference} placeholder={t("admin.refund.reference")} aria-label={t("admin.refund.reference")} maxLength={120} onChange={(e) => setReference(e.target.value)} className={FIELD} />
        <input type="text" value={refundNote} placeholder={t("admin.refund.note")} aria-label={t("admin.refund.note")} maxLength={500} onChange={(e) => setRefundNote(e.target.value)} className={FIELD} />
        <p className="text-[11px] text-muted">{t("admin.refund.hint")}</p>
        <button
          type="button"
          disabled={busy || !refundValid}
          onClick={() =>
            run(
              () => postJson(`${path}/refunds`, { type: refundType, amount: refundType === "PARTIAL" ? Number(refundAmount) : undefined, reference: reference.trim(), note: refundNote.trim() }),
              () => {
                setRefundAmount("");
                setReference("");
                setRefundNote("");
              },
            )
          }
          className="btn btn-primary min-h-10 text-xs"
        >
          {t("admin.refund.record")}
        </button>
      </div>

      {/* Estimate revision */}
      <div className="flex flex-col gap-2 border-t border-line-soft pt-3">
        <p className={LABEL}>{t("admin.estimate.title")}</p>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" inputMode="numeric" min={0} step={1} value={estimate} aria-label={t("admin.estimate.amount")} onChange={(e) => setEstimate(e.target.value)} className={FIELD} />
          <input type="text" value={estimateNote} placeholder={t("admin.estimate.note")} aria-label={t("admin.estimate.note")} maxLength={500} onChange={(e) => setEstimateNote(e.target.value)} className={FIELD} />
        </div>
        <p className="text-[11px] text-muted">{t("admin.estimate.hint")}</p>
        <button
          type="button"
          disabled={busy || !estimateValid}
          onClick={() => run(() => postJson(`${path}/estimate`, { amount: estimateValue, note: estimateNote.trim() }), () => setEstimateNote(""))}
          className="btn btn-secondary min-h-10 text-xs"
        >
          {t("admin.estimate.revise")}
        </button>
      </div>
    </div>
  );
}
