"use client";

import { Clock, MapPin, MessageCircle, Phone } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { SiteHeader } from "@/components/Header";

/**
 * Public contact details. Each one is set in Amplify (or .env.local) and appears only when it is set,
 * so nothing is shown that the organisation has not confirmed.
 */
const ADDRESS = process.env.NEXT_PUBLIC_ADDRESS?.trim() ?? "";
const MAP_URL = process.env.NEXT_PUBLIC_MAP_URL?.trim() ?? "";
const PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.replace(/\s/g, "") ?? "";
const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "") ?? "";
const HOURS = process.env.NEXT_PUBLIC_OPENING_HOURS?.trim() ?? "";

export function AboutView() {
  const { t } = useLanguage();
  const offers = ["about.o1", "about.o2", "about.o3", "about.o4"] as const;
  const hasContact = Boolean(ADDRESS || PHONE || WHATSAPP || HOURS || MAP_URL);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-12 pt-5">
        <section className="card p-5">
          <h2 className="text-lg font-semibold tracking-tight text-ink">{t("about.title")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink">{t("about.p1")}</p>
          <p className="mt-3 text-sm leading-relaxed text-muted">{t("about.p2")}</p>
        </section>

        <section className="card p-5">
          <h3 className="text-base font-semibold text-ink">{t("about.offerTitle")}</h3>
          <ul className="mt-3 flex flex-col gap-2.5">
            {offers.map((key) => (
              <li key={key} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                {t(key)}
              </li>
            ))}
          </ul>
        </section>

        <section className="card flex flex-col gap-4 p-5">
          <h3 className="text-base font-semibold text-ink">{t("about.contactTitle")}</h3>

          {ADDRESS && (
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">{t("about.address")}</p>
                <p className="whitespace-pre-line text-sm text-ink">{ADDRESS}</p>
                {MAP_URL && (
                  <a href={MAP_URL} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-semibold text-brand underline-offset-2 hover:underline">
                    {t("about.map")}
                  </a>
                )}
              </div>
            </div>
          )}

          {HOURS && (
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-muted">{t("about.hours")}</p>
                <p className="whitespace-pre-line text-sm text-ink">{HOURS}</p>
              </div>
            </div>
          )}

          {(PHONE || WHATSAPP) && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PHONE && (
                <a href={`tel:${PHONE}`} className="btn btn-secondary text-sm">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  {t("about.call")}
                </a>
              )}
              {WHATSAPP && (
                <a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary text-sm">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {t("about.whatsapp")}
                </a>
              )}
            </div>
          )}

          {!hasContact && <p className="text-sm text-muted">{t("about.noContact")}</p>}

          <a href="/contact" className="btn btn-primary w-full">
            {t("about.ask")}
          </a>
        </section>

        <p className="px-2 text-center text-xs leading-relaxed text-muted">{t("about.note")}</p>
      </main>
    </div>
  );
}
