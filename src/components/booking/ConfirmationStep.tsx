"use client";

import { Check, MapPin } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { getSlot, type AddOnId } from "@/lib/catalog";
import type { Booking } from "@/lib/booking";
import { formatRupees, formatYmd } from "@/lib/time";
import { ServiceLine } from "@/components/booking/ServiceLine";
import { DocumentChecklist } from "@/components/booking/DocumentChecklist";

interface Props {
  booking: Booking;
  onNewBooking: () => void;
}

export function ConfirmationStep({ booking, onNewBooking }: Props) {
  const { t, lang } = useLanguage();
  const slot = getSlot(booking.arrivalSlot);
  const services = [t(`pkg.${booking.packageId}.name`), ...booking.addOns.map((id: AddOnId) => t(`addon.${id}.name`))];

  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      <div className="card flex flex-col items-center gap-4 px-6 py-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-green-600 text-white shadow-sm">
          <Check className="h-7 w-7" strokeWidth={3} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-ink">{t("step3.title")}</h2>
          <p className="mt-1 text-xs text-muted">{t("step3.status")}</p>
        </div>
        <div className="w-full rounded-xl border border-dashed border-brand/40 bg-brand-soft/40 px-4 py-4">
          <p className="eyebrow">{t("step3.bookingId")}</p>
          <p className="mt-1 font-mono text-2xl font-semibold tracking-wider text-brand-dark" data-testid="booking-id">
            {booking.bookingId}
          </p>
        </div>
      </div>

      <p className="card px-5 py-4 text-sm leading-relaxed text-ink">{t("step3.reassure")}</p>

      <dl className="card divide-y divide-line-soft">
        <Row label={t("step3.date")} value={formatYmd(booking.arrivalDate, lang)} />
        <Row label={t("step3.slot")} value={slot.label} />
        <div className="px-5 py-4">
          <dt className="text-xs font-medium text-muted">{t("step3.services")}</dt>
          <dd className="mt-2 flex flex-col gap-1.5 text-sm text-ink">
            {services.map((s) => (
              <span key={s} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" strokeWidth={3} aria-hidden="true" />
                {s}
              </span>
            ))}
          </dd>
        </div>
        <Row label={t("step3.total")} value={formatRupees(booking.estimatedTotal, lang)} strong />
      </dl>

      {booking.services.length > 0 && (
        <div className="card px-5 py-4">
          <p className="text-xs font-medium text-muted">{t("svc.requestedTitle")}</p>
          <ul className="mt-2 flex flex-col gap-3">
            {booking.services.map((service) => (
              <ServiceLine key={service.kind} service={service} showStatus />
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-muted">{t("svc.confirmNote")}</p>
        </div>
      )}

      <DocumentChecklist />

      <div className="card flex gap-3 px-5 py-4">
        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-ink">{t("step3.landmark")}</p>
          <p className="mt-1 text-xs text-muted">{t("step3.landmarkHint")}</p>
        </div>
      </div>

      <a href={`/track?booking=${encodeURIComponent(booking.bookingId)}`} className="btn btn-primary w-full">
        {t("step3.track")}
      </a>

      <button type="button" onClick={onNewBooking} className="btn btn-secondary w-full">
        {t("step3.newBooking")}
      </button>
    </div>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className={strong ? "text-lg font-semibold text-ink" : "text-right text-sm text-ink"}>{value}</dd>
    </div>
  );
}
