"use client";

import { BedDouble, Check, Flame, Package, Ship, TreePine, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { WizardForm } from "@/components/booking/BookingWizard";
import { InfoSections } from "@/components/booking/InfoSections";
import {
  ADDON_IDS,
  ADDON_PRICE,
  BOOKABLE_DAYS_AHEAD,
  PACKAGE_IDS,
  PACKAGE_ITEMS,
  PACKAGE_PRICE,
  RECOMMENDED_PACKAGE,
  SLOTS,
  computeEstimatedTotal,
  type AddOnId,
  type PackageId,
  type SlotId,
} from "@/lib/catalog";
import { addDays, formatRupees, formatYmd, isBookableDate, isSlotPast, istToday } from "@/lib/time";

const PACKAGE_ICON: Record<PackageId, LucideIcon> = {
  essential: Flame,
  complete: Package,
};

const ADDON_ICON: Record<AddOnId, LucideIcon> = {
  premium_wood: TreePine,
  asthi_visarjan: Ship,
  janki_niwas_room: BedDouble,
};

interface Props {
  form: WizardForm;
  now: Date | null;
  onChange: (patch: Partial<WizardForm>) => void;
  onContinue: () => void;
}

export function ScheduleStep({ form, now, onChange, onContinue }: Props) {
  const { t, lang } = useLanguage();

  if (!now) {
    return <p className="py-16 text-center text-base text-muted">{t("step1.loading")}</p>;
  }

  const today = istToday(now);
  const tomorrow = addDays(today, 1);
  const maxDate = addDays(today, BOOKABLE_DAYS_AHEAD);

  const slotSelected = form.arrivalSlot !== "";
  const slotAvailable =
    slotSelected && !isSlotPast(form.arrivalDate, SLOTS.find((s) => s.id === form.arrivalSlot)?.startMinutes ?? 0, now);
  const dateValid = isBookableDate(form.arrivalDate, BOOKABLE_DAYS_AHEAD, now);
  const canContinue = dateValid && slotAvailable;
  const total = computeEstimatedTotal(form.packageId, form.addOns);

  function toggleAddOn(id: AddOnId) {
    const next = form.addOns.includes(id) ? form.addOns.filter((a) => a !== id) : [...form.addOns, id];
    onChange({ addOns: next });
  }

  const dateChipClass = (active: boolean) =>
    `flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 px-3 py-2 text-base font-bold transition-colors ${
      active ? "border-brand bg-brand text-white" : "border-line bg-white text-ink active:bg-stone-100"
    }`;

  return (
    <div className="flex flex-col gap-7">
      {/* Arrival date */}
      <section aria-labelledby="date-heading" className="flex flex-col gap-3">
        <h2 id="date-heading" className="sr-only">
          {t("step1.date")}
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            aria-pressed={form.arrivalDate === today}
            onClick={() => onChange({ arrivalDate: today })}
            className={dateChipClass(form.arrivalDate === today)}
          >
            {t("step1.today")}
            <span className="text-xs font-normal opacity-90">{formatYmd(today, lang)}</span>
          </button>
          <button
            type="button"
            aria-pressed={form.arrivalDate === tomorrow}
            onClick={() => onChange({ arrivalDate: tomorrow })}
            className={dateChipClass(form.arrivalDate === tomorrow)}
          >
            {t("step1.tomorrow")}
            <span className="text-xs font-normal opacity-90">{formatYmd(tomorrow, lang)}</span>
          </button>
        </div>
        <label htmlFor="arrival-date" className="text-sm font-semibold text-muted">
          {t("step1.pickDate")}
        </label>
        <input
          id="arrival-date"
          type="date"
          min={today}
          max={maxDate}
          value={form.arrivalDate}
          onChange={(e) => {
            if (e.target.value) onChange({ arrivalDate: e.target.value });
          }}
          className="min-h-14 w-full rounded-xl border-2 border-line bg-white px-4 text-lg text-ink focus:border-brand focus:outline-none"
        />
      </section>

      {/* Arrival time window */}
      <section aria-labelledby="slot-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="slot-heading" className="text-lg font-bold text-ink">
            {t("step1.slot")}
          </h2>
          <p className="text-sm text-muted">{t("step1.slotHint")}</p>
        </div>
        <div role="radiogroup" aria-labelledby="slot-heading" className="grid grid-cols-2 gap-3">
          {SLOTS.map((slot) => {
            const past = isSlotPast(form.arrivalDate, slot.startMinutes, now);
            const active = form.arrivalSlot === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={past}
                onClick={() => onChange({ arrivalSlot: slot.id as SlotId })}
                className={`flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center text-sm font-semibold transition-colors last:col-span-2 ${
                  past
                    ? "cursor-not-allowed border-line bg-stone-100 text-stone-400"
                    : active
                      ? "border-brand bg-brand text-white"
                      : "border-line bg-white text-ink active:bg-stone-100"
                }`}
              >
                <span className={past ? "line-through" : undefined}>{slot.label}</span>
                {past && <span className="text-xs font-normal">({t("step1.slotPassed")})</span>}
              </button>
            );
          })}
        </div>
      </section>

      {/* Base packages */}
      <section aria-labelledby="pkg-heading" className="flex flex-col gap-3">
        <h2 id="pkg-heading" className="text-lg font-bold text-ink">
          {t("step1.packages")}
        </h2>
        <div role="radiogroup" aria-labelledby="pkg-heading" className="flex flex-col gap-3">
          {PACKAGE_IDS.map((id: PackageId) => {
            const active = form.packageId === id;
            const Icon = PACKAGE_ICON[id];
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ packageId: id })}
                className={`relative w-full rounded-2xl border-2 p-4 text-left transition-colors ${
                  active ? "border-brand bg-brand-soft" : "border-line bg-white active:bg-stone-100"
                }`}
              >
                {id === RECOMMENDED_PACKAGE && (
                  <span className="mb-2 inline-block rounded-full bg-brand px-3 py-1 text-xs font-bold text-white">
                    {t("step1.recommended")}
                  </span>
                )}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-base font-bold text-ink">
                      <Icon className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
                      {t(`pkg.${id}.name`)}
                    </p>
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {PACKAGE_ITEMS[id].map((item) => (
                        <li key={item} className="flex items-start gap-2 text-sm leading-snug text-muted">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={3} aria-hidden="true" />
                          {t(item)}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className="text-lg font-bold text-ink">{formatRupees(PACKAGE_PRICE[id], lang)}</span>
                    <span
                      aria-hidden="true"
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                        active ? "border-brand bg-brand text-white" : "border-line"
                      }`}
                    >
                      {active && <Check className="h-4 w-4" strokeWidth={3} />}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Optional add-ons */}
      <section aria-labelledby="addon-heading" className="flex flex-col gap-3">
        <h2 id="addon-heading" className="text-lg font-bold text-ink">
          {t("step1.addOns")}
        </h2>
        <div className="flex flex-col gap-3">
          {ADDON_IDS.map((id) => {
            const checked = form.addOns.includes(id);
            const price = ADDON_PRICE[id];
            const Icon = ADDON_ICON[id];
            return (
              <label
                key={id}
                className={`flex cursor-pointer gap-3 rounded-2xl border-2 p-4 transition-colors ${
                  checked ? "border-brand bg-brand-soft" : "border-line bg-white"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleAddOn(id)}
                  className="mt-1 h-6 w-6 shrink-0 accent-[#B45309]"
                />
                <Icon className="mt-0.5 h-6 w-6 shrink-0 text-brand" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold text-ink">{t(`addon.${id}.name`)}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted">{t(`addon.${id}.desc`)}</span>
                </span>
                <span className="shrink-0 text-right text-sm font-bold text-ink">
                  {price > 0 ? `+${formatRupees(price, lang)}` : t("addon.onCall")}
                </span>
              </label>
            );
          })}
        </div>
      </section>

      <InfoSections />

      {/* Sticky summary bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 shadow-[0_-4px_16px_rgba(28,25,23,0.08)] backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-4 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("summary.estimated")}</p>
            <p className="text-2xl font-bold leading-tight text-ink" aria-live="polite">
              {formatRupees(total, lang)}
            </p>
            <p className="truncate text-xs text-muted">{t("summary.estimatedNote")}</p>
          </div>
          <button
            type="button"
            onClick={onContinue}
            disabled={!canContinue}
            className="min-h-14 shrink-0 rounded-xl bg-brand px-6 text-base font-bold text-white shadow-sm transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
          >
            {t("summary.continue")}
          </button>
        </div>
      </div>
    </div>
  );
}
