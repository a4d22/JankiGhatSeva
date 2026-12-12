"use client";

import { useLanguage } from "@/components/LanguageProvider";
import type { ServiceRequest } from "@/lib/booking";

/** One seating/stay or transport request, as the family sees it. Shows no prices. */
export function ServiceLine({ service, showStatus = false }: { service: ServiceRequest; showStatus?: boolean }) {
  const { t } = useLanguage();

  const name =
    service.kind === "SUPPORT" && service.option
      ? t(`svc.support.${service.option}.name`)
      : service.kind === "TRANSPORT" && service.transportMode
        ? t(`svc.mode.${service.transportMode}`)
        : "";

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
      <span className="text-sm font-medium text-ink">
        {t(`svc.kind.${service.kind}`)}: {name}
      </span>
      <span className="text-xs text-muted">{details}</span>
      {showStatus && <span className="text-xs font-medium text-brand-dark">{t(`svc.status.${service.status}`)}</span>}
    </li>
  );
}
