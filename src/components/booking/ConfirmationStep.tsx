"use client";

import { Check, MapPin } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { getSlot, type AddOnId } from "@/lib/catalog";
import type { Booking } from "@/lib/booking";
import { formatRupees, formatYmd } from "@/lib/time";

interface Props {
  booking: Booking;
  onNewBooking: () => void;
}

export function ConfirmationStep({ booking, onNewBooking }: Props) {
  const { t, lang } = useLanguage();
  const slot = getSlot(booking.arrivalSlot);
  const services = [
    t(`pkg.${booking.packageId}.name`),
    ...booking.addOns.map((id: AddOnId) => t(`addon.${id}.name`)),
  ];

  return (
    <div className="flex flex-col gap-6" aria-live="polite">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-green-600 text-white">
          <Check className="h-8 w-8" strokeWidth={3} aria-hidden="true" />
        </span>
        <h2 className="text-xl font-bold text-ink">{t("step3.title")}</h2>
      </div>

      <div className="rounded-2xl border-2 border-brand bg-white p-5 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-muted">{t("step3.bookingId")}</p>
        <p className="mt-1 font-mono text-3xl font-bold tracking-wider text-brand" data-testid="booking-id">
          {booking.bookingId}
        </p>
        <p className="mt-2 text-sm font-semibold text-muted">{t("step3.status")}</p>
      </div>

      <p className="rounded-2xl bg-brand-soft px-5 py-4 text-lg font-semibold leading-relaxed text-ink">
        {t("step3.reassure")}
      </p>

      <dl className="divide-y divide-line rounded-2xl border border-line bg-white">
        <Row label={t("step3.date")} value={formatYmd(booking.arrivalDate, lang)} />
        <Row label={t("step3.slot")} value={slot.label} />
        <div className="px-4 py-3">
          <dt className="text-sm font-semibold text-muted">{t("step3.services")}</dt>
          <dd className="mt-1 flex flex-col gap-1 text-base text-ink">
            {services.map((s) => (
              <span key={s}>• {s}</span>
            ))}
          </dd>
        </div>
        <Row label={t("step3.total")} value={formatRupees(booking.estimatedTotal, lang)} strong />
      </dl>

      <div className="flex gap-3 rounded-2xl border border-line bg-white p-4">
        <MapPin className="mt-0.5 h-6 w-6 shrink-0 text-brand" aria-hidden="true" />
        <div>
          <p className="font-bold text-ink">{t("step3.landmark")}</p>
          <p className="mt-1 text-sm text-muted">{t("step3.landmarkHint")}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onNewBooking}
        className="min-h-14 w-full rounded-xl border-2 border-brand bg-white text-base font-bold text-brand"
      >
        {t("step3.newBooking")}
      </button>
    </div>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <dt className="text-sm font-semibold text-muted">{label}</dt>
      <dd className={strong ? "text-xl font-bold text-ink" : "text-right text-base text-ink"}>{value}</dd>
    </div>
  );
}
