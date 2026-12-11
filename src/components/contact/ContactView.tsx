"use client";

import { useState, type FormEvent } from "react";
import { MessageCircle, Phone, Send } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { SiteHeader } from "@/components/Header";
import { ApiError, postJson } from "@/lib/client-api";
import { ENQUIRY_CATEGORIES, type EnquiryCategory } from "@/lib/catalog";
import { MAX_ENQUIRY_MESSAGE } from "@/lib/contact-validation";
import { rememberEnquiry } from "@/lib/saved-bookings";
import { MAX_NAME_LENGTH, isValidIndianMobile, normalizeIndianMobile } from "@/lib/validation";

/** Optional public contact details, set in .env.local / Amplify. Buttons are hidden when unset. */
const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.replace(/\s/g, "") ?? "";
const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "") ?? "";

export function ContactView() {
  const { t, tError } = useLanguage();
  const [category, setCategory] = useState<EnquiryCategory>("BOOKING_QUERY");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phoneNormalized = normalizeIndianMobile(phone);
  const valid =
    name.trim().length >= 2 &&
    name.trim().length <= MAX_NAME_LENGTH &&
    isValidIndianMobile(phoneNormalized) &&
    message.trim().length >= 5 &&
    message.trim().length <= MAX_ENQUIRY_MESSAGE;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await postJson<{ enquiryId: string }>("/api/enquiries", {
        category,
        name: name.trim(),
        phone: phoneNormalized,
        message: message.trim(),
      });
      // Keep it in this device's history (ID, category and message only).
      rememberEnquiry({
        enquiryId: res.enquiryId,
        category,
        message: message.trim(),
        at: new Date().toISOString(),
      });
      setSent(true);
      setMessage("");
    } catch (err) {
      setError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setBusy(false);
    }
  }

  const label = "mb-1.5 block text-xs font-medium text-muted";

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-12 pt-5">
        <section className="card p-5">
          <h2 className="text-lg font-semibold tracking-tight text-ink">{t("contact.title")}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t("contact.sub")}</p>

          {(SUPPORT_PHONE || WHATSAPP_NUMBER) && (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SUPPORT_PHONE && (
                <a href={`tel:${SUPPORT_PHONE}`} className="btn btn-secondary text-sm">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  {t("contact.call")}
                </a>
              )}
              {WHATSAPP_NUMBER && (
                <a href={`https://wa.me/${WHATSAPP_NUMBER}`} className="btn btn-secondary text-sm" target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {t("contact.whatsapp")}
                </a>
              )}
            </div>
          )}
        </section>

        <section className="card p-5">
          {sent ? (
            <p role="status" className="rounded-xl bg-green-50 px-4 py-4 text-sm font-medium text-green-800">
              {t("contact.sent")}
            </p>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4">
              <fieldset>
                <legend className={label}>{t("contact.category")} *</legend>
                <div className="flex flex-col gap-2">
                  {ENQUIRY_CATEGORIES.map((c) => (
                    <label
                      key={c}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm ${
                        category === c ? "border-brand bg-brand-soft/50 text-ink" : "border-line-soft bg-white text-ink"
                      }`}
                    >
                      <input
                        type="radio"
                        name="category"
                        value={c}
                        checked={category === c}
                        onChange={() => setCategory(c)}
                        className="h-4 w-4 accent-[#B45309]"
                      />
                      {t(`enq.cat.${c}`)}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <label htmlFor="contact-name" className={label}>
                  {t("contact.name")} *
                </label>
                <input
                  id="contact-name"
                  className="field"
                  autoComplete="name"
                  maxLength={MAX_NAME_LENGTH}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="contact-phone" className={label}>
                  {t("step2.mobile")} *
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  className="field"
                  placeholder="98XXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="contact-message" className={label}>
                  {t("contact.message")} *
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  maxLength={MAX_ENQUIRY_MESSAGE}
                  className="field min-h-24 resize-y py-2.5"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </div>

              {error && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
                  {error}
                </p>
              )}

              <button type="submit" disabled={!valid || busy} className="btn btn-primary w-full">
                <Send className="h-4 w-4" aria-hidden="true" />
                {busy ? t("contact.sending") : t("contact.send")}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
