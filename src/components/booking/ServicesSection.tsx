"use client";

import { useLanguage } from "@/components/LanguageProvider";
import type { StayChoice, WizardForm } from "@/components/booking/BookingWizard";
import { STAY_KINDS, TRANSPORT_MODES, type StayKind, type TransportMode } from "@/lib/catalog";
import { MAX_DAYS, MAX_HEADCOUNT, MAX_PLACE_LENGTH, MAX_SPECIAL_REQUESTS, MAX_TIME_LENGTH } from "@/lib/validation";

interface Props {
  form: WizardForm;
  onChange: (patch: Partial<WizardForm>) => void;
}

const LABEL = "mb-1.5 block text-xs font-medium text-muted";

function choiceClass(active: boolean) {
  return `flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
    active ? "border-brand bg-brand-soft/50" : "border-line-soft bg-white hover:border-line"
  }`;
}

/** Seating, refreshment, temporary stay and full stay. Each ticked item is its own request. */
export function StayChoices({ form, onChange }: Props) {
  const { t } = useLanguage();

  function setStay(kind: StayKind, next: Partial<StayChoice>) {
    onChange({ stays: { ...form.stays, [kind]: { ...form.stays[kind], ...next } } });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="-mt-2 text-xs leading-relaxed text-muted">{t("svc.stay.hint")}</p>
      {STAY_KINDS.map((kind) => {
        const choice = form.stays[kind];
        return (
          <div key={kind} className="flex flex-col gap-3">
            <label className={choiceClass(choice.enabled)}>
              <input
                type="checkbox"
                checked={choice.enabled}
                onChange={(e) => setStay(kind, { enabled: e.target.checked })}
                className="mt-1 h-4 w-4 shrink-0 accent-[#B45309]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{t(`svc.kind.${kind}`)}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">{t(`svc.desc.${kind}`)}</span>
              </span>
            </label>

            {choice.enabled && (
              <div className="grid grid-cols-2 gap-3 pl-2">
                <label className="flex flex-col">
                  <span className={LABEL}>{t("svc.headcount")}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_HEADCOUNT}
                    value={choice.headcount}
                    onChange={(e) => setStay(kind, { headcount: e.target.value })}
                    className="field"
                  />
                </label>
                {kind === "FULL_STAY" && (
                  <label className="flex flex-col">
                    <span className={LABEL}>{t("svc.days")}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_DAYS}
                      value={choice.days}
                      onChange={(e) => setStay(kind, { days: e.target.value })}
                      className="field"
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Transport for people only. Pick-up, drop-off, or both. */
export function TransportChoices({ form, onChange }: Props) {
  const { t } = useLanguage();
  const { transport } = form;

  const setTransport = (next: Partial<WizardForm["transport"]>) => onChange({ transport: { ...transport, ...next } });
  const needsPickup = transport.mode === "PICKUP" || transport.mode === "BOTH";
  const needsDrop = transport.mode === "DROP" || transport.mode === "BOTH";

  return (
    <div className="flex flex-col gap-3">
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
          <div role="radiogroup" aria-label={t("svc.transport.enable")} className="flex flex-col gap-2">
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
  );
}

/** Anything else the family wants the coordinator to know. Shows the first problem with the service choices. */
export function OtherNeeds({ form, error, onChange }: Props & { error: string | null }) {
  const { t, tError } = useLanguage();
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col">
        <span className="sr-only">{t("svc.other")}</span>
        <textarea
          rows={3}
          maxLength={MAX_SPECIAL_REQUESTS}
          value={form.specialRequests}
          onChange={(e) => onChange({ specialRequests: e.target.value })}
          className="field min-h-20 resize-y py-2.5"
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
