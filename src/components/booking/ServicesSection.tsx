"use client";

import { useLanguage } from "@/components/LanguageProvider";
import type { WizardForm } from "@/components/booking/BookingWizard";
import { SUPPORT_OPTIONS, TRANSPORT_MODES, type SupportOption, type TransportMode } from "@/lib/catalog";
import { MAX_DAYS, MAX_HEADCOUNT, MAX_PLACE_LENGTH, MAX_SPECIAL_REQUESTS, MAX_TIME_LENGTH } from "@/lib/validation";

interface Props {
  form: WizardForm;
  error: string | null;
  onChange: (patch: Partial<WizardForm>) => void;
}

const SUB_HEADING = "text-[11px] font-medium uppercase tracking-wide text-muted";
const LABEL = "mb-1.5 block text-xs font-medium text-muted";

function choiceClass(active: boolean) {
  return `flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
    active ? "border-brand bg-brand-soft/50" : "border-line-soft bg-white hover:border-line"
  }`;
}

/**
 * Optional seating/stay and transport requests, plus anything else the family needs.
 * Nothing here is priced online: the coordinator discusses it and sets any charge.
 */
export function ServicesSection({ form, error, onChange }: Props) {
  const { t, tError } = useLanguage();
  const { support, transport } = form;

  const setSupport = (next: Partial<WizardForm["support"]>) => onChange({ support: { ...support, ...next } });
  const setTransport = (next: Partial<WizardForm["transport"]>) => onChange({ transport: { ...transport, ...next } });
  const needsPickup = transport.mode === "PICKUP" || transport.mode === "BOTH";
  const needsDrop = transport.mode === "DROP" || transport.mode === "BOTH";

  return (
    <div className="flex flex-col gap-5">
      <p className="-mt-2 text-xs leading-relaxed text-muted">{t("svc.hint")}</p>

      {/* Seating / stay */}
      <div className="flex flex-col gap-3">
        <p className={SUB_HEADING}>{t("svc.support.title")}</p>
        <div role="radiogroup" aria-label={t("svc.support.title")} className="flex flex-col gap-2">
          <label className={choiceClass(support.option === "")}>
            <input
              type="radio"
              name="support"
              checked={support.option === ""}
              onChange={() => setSupport({ option: "", headcount: "", days: "" })}
              className="mt-1 h-4 w-4 shrink-0 accent-[#B45309]"
            />
            <span className="text-sm font-medium text-ink">{t("svc.none")}</span>
          </label>
          {SUPPORT_OPTIONS.map((id: SupportOption) => (
            <label key={id} className={choiceClass(support.option === id)}>
              <input
                type="radio"
                name="support"
                checked={support.option === id}
                onChange={() => setSupport({ option: id })}
                className="mt-1 h-4 w-4 shrink-0 accent-[#B45309]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{t(`svc.support.${id}.name`)}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">{t(`svc.support.${id}.desc`)}</span>
              </span>
            </label>
          ))}
        </div>

        {support.option !== "" && (
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col">
              <span className={LABEL}>{t("svc.headcount")}</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_HEADCOUNT}
                value={support.headcount}
                onChange={(e) => setSupport({ headcount: e.target.value })}
                className="field"
              />
            </label>
            {support.option === "full_service" && (
              <label className="flex flex-col">
                <span className={LABEL}>{t("svc.days")}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_DAYS}
                  value={support.days}
                  onChange={(e) => setSupport({ days: e.target.value })}
                  className="field"
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* Transport */}
      <div className="flex flex-col gap-3">
        <p className={SUB_HEADING}>{t("svc.transport.title")}</p>
        <label className={choiceClass(transport.enabled)}>
          <input
            type="checkbox"
            checked={transport.enabled}
            onChange={(e) =>
              setTransport(
                e.target.checked
                  ? { enabled: true }
                  : { enabled: false, mode: "", headcount: "", pickupPoint: "", dropPoint: "", preferredTime: "" },
              )
            }
            className="mt-1 h-4 w-4 shrink-0 accent-[#B45309]"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">{t("svc.transport.enable")}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted">{t("svc.transport.peopleOnly")}</span>
          </span>
        </label>

        {transport.enabled && (
          <div className="flex flex-col gap-3 rounded-xl border border-line-soft p-3.5">
            <div role="radiogroup" aria-label={t("svc.transport.title")} className="flex flex-col gap-2">
              {TRANSPORT_MODES.map((mode: TransportMode) => (
                <label key={mode} className={choiceClass(transport.mode === mode)}>
                  <input
                    type="radio"
                    name="transport-mode"
                    checked={transport.mode === mode}
                    onChange={() => setTransport({ mode })}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#B45309]"
                  />
                  <span className="text-sm font-medium text-ink">{t(`svc.mode.${mode}`)}</span>
                </label>
              ))}
            </div>

            {transport.mode !== "" && (
              <>
                <label className="flex flex-col">
                  <span className={LABEL}>{t("svc.headcount")}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_HEADCOUNT}
                    value={transport.headcount}
                    onChange={(e) => setTransport({ headcount: e.target.value })}
                    className="field"
                  />
                </label>
                {needsPickup && (
                  <label className="flex flex-col">
                    <span className={LABEL}>{t("svc.pickupPoint")}</span>
                    <input
                      type="text"
                      maxLength={MAX_PLACE_LENGTH}
                      value={transport.pickupPoint}
                      onChange={(e) => setTransport({ pickupPoint: e.target.value })}
                      className="field"
                    />
                  </label>
                )}
                {needsDrop && (
                  <label className="flex flex-col">
                    <span className={LABEL}>{t("svc.dropPoint")}</span>
                    <input
                      type="text"
                      maxLength={MAX_PLACE_LENGTH}
                      value={transport.dropPoint}
                      onChange={(e) => setTransport({ dropPoint: e.target.value })}
                      className="field"
                    />
                  </label>
                )}
                <label className="flex flex-col">
                  <span className={LABEL}>{t("svc.time")}</span>
                  <input
                    type="text"
                    maxLength={MAX_TIME_LENGTH}
                    value={transport.preferredTime}
                    onChange={(e) => setTransport({ preferredTime: e.target.value })}
                    className="field"
                  />
                </label>
              </>
            )}
          </div>
        )}
      </div>

      {/* Anything else */}
      <label className="flex flex-col">
        <span className={SUB_HEADING}>{t("svc.other")}</span>
        <textarea
          rows={3}
          maxLength={MAX_SPECIAL_REQUESTS}
          value={form.specialRequests}
          onChange={(e) => onChange({ specialRequests: e.target.value })}
          className="field mt-2 min-h-20 resize-y py-2.5"
        />
      </label>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {tError(error)}
        </p>
      )}
    </div>
  );
}
