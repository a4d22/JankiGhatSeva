"use client";

import type { ReactNode } from "react";
import { Check, Flame, Package, Ship, TreePine, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { WizardForm } from "@/components/booking/BookingWizard";
import { InfoSections } from "@/components/booking/InfoSections";
import { OtherNeeds, StayChoices, TransportChoices } from "@/components/booking/ServicesSection";
import type { DocumentTicks } from "@/components/booking/DocumentChecklist";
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
  documentsComplete,
  type AddOnId,
  type DocumentId,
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
};

interface Props {
  form: WizardForm;
  now: Date | null;
  /** Error code from the service choices, or null when they are valid. */
  servicesError: string | null;
  documents: DocumentTicks;
  onDocumentToggle: (id: DocumentId, value: boolean) => void;
  onChange: (patch: Partial<WizardForm>) => void;
  onContinue: () => void;
}

function Section({ n, id, title, children }: { n: number; id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
          {n}
        </span>
        <h2 id={id} className="text-base font-semibold text-ink">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

export function ScheduleStep({ form, now, servicesError, documents, onDocumentToggle, onChange, onContinue }: Props) {
  const { t, lang } = useLanguage();

  if (!now) {
    return <p className="py-16 text-center text-sm text-muted">{t("step1.loading")}</p>;
  }

  const today = istToday(now);
  const tomorrow = addDays(today, 1);
  const maxDate = addDays(today, BOOKABLE_DAYS_AHEAD);

  const slotAvailable =
    form.arrivalSlot !== "" &&
    !isSlotPast(form.arrivalDate, SLOTS.find((s) => s.id === form.arrivalSlot)?.startMinutes ?? 0, now);
  const dateValid = isBookableDate(form.arrivalDate, BOOKABLE_DAYS_AHEAD, now);
  const canContinue = dateValid && slotAvailable && servicesError === null && documentsComplete(documents);
  const total = computeEstimatedTotal(form.packageId, form.addOns);

  function toggleAddOn(id: AddOnId) {
    const next = form.addOns.includes(id) ? form.addOns.filter((a) => a !== id) : [...form.addOns, id];
    onChange({ addOns: next });
  }

  const dayOption = (active: boolean) =>
    `flex flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-left transition-all ${
      active ? "border-brand bg-brand-soft/60 ring-1 ring-brand" : "border-line-soft bg-white hover:border-line"
    }`;

  return (
    <div className="flex flex-col gap-4">
      <Section n={1} id="date-heading" title={t("step1.date")}>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            aria-pressed={form.arrivalDate === today}
            onClick={() => onChange({ arrivalDate: today })}
            className={dayOption(form.arrivalDate === today)}
          >
            <span className="text-sm font-semibold text-ink">{t("step1.today")}</span>
            <span className="text-xs text-muted">{formatYmd(today, lang)}</span>
          </button>
          <button
            type="button"
            aria-pressed={form.arrivalDate === tomorrow}
            onClick={() => onChange({ arrivalDate: tomorrow })}
            className={dayOption(form.arrivalDate === tomorrow)}
          >
            <span className="text-sm font-semibold text-ink">{t("step1.tomorrow")}</span>
            <span className="text-xs text-muted">{formatYmd(tomorrow, lang)}</span>
          </button>
        </div>
        <label htmlFor="arrival-date" className="mt-4 block text-xs font-medium text-muted">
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
          className="field mt-2"
        />
      </Section>

      <Section n={2} id="slot-heading" title={t("step1.slot")}>
        <p className="-mt-2 mb-4 text-xs text-muted">{t("step1.slotHint")}</p>
        <div role="radiogroup" aria-labelledby="slot-heading" className="grid grid-cols-2 gap-2">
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
                className={`flex min-h-12 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center text-sm font-medium transition-all last:col-span-2 ${
                  past
                    ? "cursor-not-allowed border-line-soft bg-stone-50 text-stone-400"
                    : active
                      ? "border-brand bg-brand text-white shadow-sm"
                      : "border-line-soft bg-white text-ink hover:border-line"
                }`}
              >
                <span className={past ? "line-through" : undefined}>{slot.label}</span>
                {past && <span className="text-[11px] font-normal">({t("step1.slotPassed")})</span>}
              </button>
            );
          })}
        </div>
      </Section>

      <Section n={3} id="pkg-heading" title={t("step1.packages")}>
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
                className={`w-full rounded-xl border p-4 text-left transition-all ${
                  active ? "border-brand bg-brand-soft/50 ring-1 ring-brand" : "border-line-soft bg-white hover:border-line"
                }`}
              >
                {id === RECOMMENDED_PACKAGE && (
                  <span className="mb-2 inline-block rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    {t("step1.recommended")}
                  </span>
                )}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <Icon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                      {t(`pkg.${id}.name`)}
                    </p>
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {PACKAGE_ITEMS[id].map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-muted">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" strokeWidth={3} aria-hidden="true" />
                          {t(item)}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-3">
                    <span className="text-base font-semibold text-ink">{formatRupees(PACKAGE_PRICE[id], lang)}</span>
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        active ? "border-brand bg-brand text-white" : "border-line"
                      }`}
                    >
                      {active && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Section>

      <Section n={4} id="addon-heading" title={t("step1.addOns")}>
        <div className="flex flex-col gap-2">
          {ADDON_IDS.map((id) => {
            const checked = form.addOns.includes(id);
            const price = ADDON_PRICE[id];
            const Icon = ADDON_ICON[id];
            return (
              <label
                key={id}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
                  checked ? "border-brand bg-brand-soft/50" : "border-line-soft bg-white hover:border-line"
                }`}
              >
                <input type="checkbox" checked={checked} onChange={() => toggleAddOn(id)} className="mt-1 h-4 w-4 shrink-0 accent-[#B45309]" />
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{t(`addon.${id}.name`)}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">{t(`addon.${id}.desc`)}</span>
                </span>
                <span className="shrink-0 text-right text-xs font-semibold text-ink">
                  {price > 0 ? `+${formatRupees(price, lang)}` : t("addon.onCall")}
                </span>
              </label>
            );
          })}
        </div>
      </Section>

      <Section n={5} id="stay-heading" title={t("svc.stay.title")}>
        <StayChoices form={form} onChange={onChange} />
      </Section>

      <Section n={6} id="transport-heading" title={t("svc.transport.section")}>
        <TransportChoices form={form} onChange={onChange} />
      </Section>

      <Section n={7} id="other-heading" title={t("svc.other")}>
        <OtherNeeds form={form} error={servicesError} onChange={onChange} />
      </Section>

      <InfoSections documents={documents} onDocumentToggle={onDocumentToggle} />

      {/* Sticky total + continue */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line-soft bg-white/90 shadow-[0_-8px_24px_rgb(28_25_23/0.06)] backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center gap-4 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{t("summary.estimated")}</p>
            <p className="text-xl font-semibold leading-tight text-ink" aria-live="polite">
              {formatRupees(total, lang)}
            </p>
            <p className="truncate text-[11px] text-muted">{t("summary.estimatedNote")}</p>
          </div>
          <button type="button" onClick={onContinue} disabled={!canContinue} className="btn btn-primary shrink-0 px-6">
            {t("summary.continue")}
          </button>
        </div>
      </div>
    </div>
  );
}
