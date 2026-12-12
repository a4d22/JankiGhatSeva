"use client";

import { useLanguage } from "@/components/LanguageProvider";
import type { ServiceChange, ServiceRequest } from "@/lib/booking";
import type { DictKey } from "@/lib/i18n";

/** One seating, refreshment, stay or transport request, as the family sees it. Shows no prices. */
export function ServiceLine({ service, showStatus = false }: { service: ServiceRequest; showStatus?: boolean }) {
  const { t } = useLanguage();

  const title =
    service.kind === "TRANSPORT"
      ? `${t("svc.kind.TRANSPORT")}${service.transportMode ? ` · ${t(`svc.mode.${service.transportMode}`)}` : ""}`
      : t(`svc.kind.${service.kind}`);

  const details = [
    `${service.headcount} ${t("svc.people")}`,
    service.days ? `${service.days} ${t("svc.dayUnit")}` : null,
    service.pickupPoint ? `${t("svc.pickupShort")}: ${service.pickupPoint}` : null,
    service.dropPoint ? `${t("svc.dropShort")}: ${service.dropPoint}` : null,
    service.preferredTime ? `${t("svc.time")}: ${service.preferredTime}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="flex flex-col gap-0.5">
      <span className="text-sm font-medium text-ink">{title}</span>
      <span className="text-xs text-muted">{details}</span>
      {showStatus && <span className="text-xs font-medium text-brand-dark">{t(`svc.status.${service.status}`)}</span>}
    </li>
  );
}

const CHANGE_LABEL: Record<ServiceChange["field"], DictKey> = {
  headcount: "svc.headcount",
  days: "svc.days",
  mode: "svc.transport.mode",
  pickupPoint: "svc.pickupShort",
  dropPoint: "svc.dropShort",
  preferredTime: "svc.time",
};

/** The old and new value of each field a coordinator changed on a service request. */
export function ChangeList({ changes }: { changes: ServiceChange[] }) {
  const { t } = useLanguage();
  const show = (field: ServiceChange["field"], value: string | number | null) => {
    if (value === null || value === "") return "—";
    return field === "mode" ? t(`svc.mode.${String(value)}` as DictKey) : String(value);
  };
  return (
    <ul className="mt-1 flex flex-col gap-0.5">
      {changes.map((c) => (
        <li key={c.field} className="text-xs text-ink">
          {t(CHANGE_LABEL[c.field])}: <span className="text-muted">{show(c.field, c.from)}</span> → {show(c.field, c.to)}
        </li>
      ))}
    </ul>
  );
}
