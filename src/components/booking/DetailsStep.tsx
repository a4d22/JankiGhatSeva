"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Info, Lock } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { WizardForm } from "@/components/booking/BookingWizard";
import { GENDERS, type Gender } from "@/lib/catalog";
import { ApiError, postJson } from "@/lib/client-api";
import { MAX_NAME_LENGTH, isValidIndianMobile, normalizeIndianMobile } from "@/lib/validation";

interface Props {
  otpRequired: boolean;
  form: WizardForm;
  submitting: boolean;
  onChange: (patch: Partial<WizardForm>) => void;
  onBack: () => void;
  onSubmit: () => void;
  onError: (message: string | null) => void;
}

interface SendOtpResponse {
  ok: boolean;
  resendAfterSeconds: number;
  mock: boolean;
}

interface VerifyOtpResponse {
  verified: boolean;
  verificationToken: string;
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

export function DetailsStep({ otpRequired, form, submitting, onChange, onBack, onSubmit, onError }: Props) {
  const { t, tError } = useLanguage();

  const [otpRequested, setOtpRequested] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [testMode, setTestMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const phone = normalizeIndianMobile(form.phone);
  const phoneValid = isValidIndianMobile(phone);
  const verified = Boolean(form.verificationToken) && form.verifiedPhone === phone;
  // With OTP off, a valid typed number is enough to unlock the form. With OTP on, it must be verified.
  const unlocked = otpRequired ? verified : phoneValid;
  const phoneLocked = otpRequired && verified;

  const deceasedAge = Number(form.deceasedAge);
  const nameValid = form.bookerName.trim().length >= 2 && form.bookerName.trim().length <= MAX_NAME_LENGTH;
  const deceasedValid =
    form.deceasedName.trim().length >= 2 &&
    form.deceasedName.trim().length <= MAX_NAME_LENGTH &&
    form.deceasedAge !== "" &&
    Number.isInteger(deceasedAge) &&
    deceasedAge >= 0 &&
    deceasedAge <= 130 &&
    form.deceasedGender !== "";
  const canSubmit = unlocked && nameValid && deceasedValid && !submitting;

  // Resend countdown (60 s)
  useEffect(() => {
    if (resendIn <= 0) return;
    const id = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendIn]);

  function onPhoneChange(value: string) {
    // Any change to the number invalidates a previous OTP verification.
    setOtpRequested(false);
    setOtpInput("");
    setResendIn(0);
    setSentTo(null);
    onChange({ phone: value, verifiedPhone: null, verificationToken: null });
  }

  async function sendOtp() {
    if (!phoneValid) return;
    setSending(true);
    onError(null);
    try {
      const res = await postJson<SendOtpResponse>("/api/otp/send", { phone });
      setOtpRequested(true);
      setTestMode(res.mock);
      setResendIn(res.resendAfterSeconds);
      setSentTo(phone);
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setSending(false);
    }
  }

  async function verifyOtp() {
    if (!phoneValid || otpInput.length < 4) return;
    setVerifying(true);
    onError(null);
    try {
      const res = await postJson<VerifyOtpResponse>("/api/otp/verify", { phone, otp: otpInput });
      onChange({ verificationToken: res.verificationToken, verifiedPhone: phone });
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
    } finally {
      setVerifying(false);
    }
  }

  const label = "mb-1.5 block text-xs font-medium text-muted";

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) onSubmit();
      }}
    >
      <Section n={1} id="contact-heading" title={t("step2.title")}>
        <div className="flex flex-col gap-4">
          <div>
            <label htmlFor="booker-name" className={label}>
              {t("step2.bookerName")} *
            </label>
            <input
              id="booker-name"
              className="field"
              autoComplete="name"
              maxLength={MAX_NAME_LENGTH}
              value={form.bookerName}
              onChange={(e) => onChange({ bookerName: e.target.value })}
              disabled={phoneLocked}
            />
          </div>

          <div>
            <label htmlFor="mobile" className={label}>
              {t("step2.mobile")} *
            </label>
            <div className="flex gap-2">
              <input
                id="mobile"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                className="field flex-1"
                placeholder="98XXXXXXXX"
                value={form.phone}
                onChange={(e) => onPhoneChange(e.target.value)}
                disabled={phoneLocked}
              />
              {otpRequired && !verified && (
                <button
                  type="button"
                  onClick={sendOtp}
                  disabled={!phoneValid || sending || resendIn > 0}
                  className="btn btn-primary shrink-0"
                >
                  {sending
                    ? t("step2.submitting")
                    : resendIn > 0
                      ? t("step2.resendIn", { s: resendIn })
                      : otpRequested
                        ? t("step2.resendOtp")
                        : t("step2.sendOtp")}
                </button>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="email" className={label}>
              {t("step2.email")}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              className="field"
              maxLength={120}
              value={form.email}
              onChange={(e) => onChange({ email: e.target.value })}
            />
            <p className="mt-1.5 text-[11px] text-muted">{t("step2.emailHint")}</p>
          </div>

          {!otpRequired ? (
            <p className="flex items-start gap-2 rounded-xl bg-stone-50 px-3.5 py-3 text-xs leading-relaxed text-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              {t("step2.otpOffNote")}
            </p>
          ) : verified ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-medium text-green-800">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t("step2.verified")}
              </span>
              <button
                type="button"
                onClick={() => onChange({ verifiedPhone: null, verificationToken: null })}
                className="text-xs font-semibold text-brand underline-offset-2 hover:underline"
              >
                {t("step2.changeNumber")}
              </button>
            </div>
          ) : (
            otpRequested && (
              <div className="flex flex-col gap-3 rounded-xl border border-line-soft bg-stone-50 p-4">
                <p className="text-xs text-muted">
                  {t("step2.otpSentTo", { phone: sentTo ?? phone })}
                  {testMode && <span className="ml-1 font-semibold text-brand">· {t("step2.testMode")}</span>}
                </p>
                <label htmlFor="otp" className={label}>
                  {t("step2.otpLabel")}
                </label>
                <div className="flex gap-2">
                  <input
                    id="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    className="field flex-1 tracking-[0.3em]"
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                  />
                  <button
                    type="button"
                    onClick={verifyOtp}
                    disabled={otpInput.length < 4 || verifying}
                    className="btn btn-primary shrink-0"
                  >
                    {verifying ? t("step2.submitting") : t("step2.verifyOtp")}
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </Section>

      <Section n={2} id="deceased-heading" title={t("step2.deceasedTitle")}>
        {!unlocked && (
          <p className="mb-4 flex items-center gap-2 text-xs text-muted">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            {t(otpRequired ? "step2.deceasedLocked" : "step2.phoneFirst")}
          </p>
        )}
        <div className={`flex flex-col gap-4 transition-opacity ${unlocked ? "" : "opacity-50"}`}>
          <div>
            <label htmlFor="deceased-name" className={label}>
              {t("step2.deceasedName")} *
            </label>
            <input
              id="deceased-name"
              className="field"
              maxLength={MAX_NAME_LENGTH}
              value={form.deceasedName}
              onChange={(e) => onChange({ deceasedName: e.target.value })}
              disabled={!unlocked}
            />
          </div>

          <div>
            <label htmlFor="deceased-age" className={label}>
              {t("step2.age")} *
            </label>
            <input
              id="deceased-age"
              type="number"
              inputMode="numeric"
              min={0}
              max={130}
              className="field"
              value={form.deceasedAge}
              onChange={(e) => onChange({ deceasedAge: e.target.value })}
              disabled={!unlocked}
            />
          </div>

          <fieldset disabled={!unlocked}>
            <legend className={label}>{t("step2.gender")} *</legend>
            <div role="radiogroup" className="grid grid-cols-3 gap-2">
              {GENDERS.map((g: Gender) => {
                const active = form.deceasedGender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChange({ deceasedGender: g })}
                    className={`min-h-12 rounded-xl border px-2 text-sm font-medium transition-all disabled:cursor-not-allowed ${
                      active ? "border-brand bg-brand text-white shadow-sm" : "border-line-soft bg-white text-ink hover:border-line"
                    }`}
                  >
                    {t(`gender.${g}`)}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>
      </Section>

      <p className="rounded-xl border border-brand/20 bg-brand-soft/60 px-4 py-3 text-xs leading-relaxed text-ink">
        {t("step2.payment")}
      </p>

      <div className="flex flex-col gap-2 pt-1">
        <button type="submit" disabled={!canSubmit} className="btn btn-primary min-h-14 w-full text-base">
          {submitting ? t("step2.submitting") : t("step2.confirm")}
        </button>
        <button type="button" onClick={onBack} disabled={submitting} className="btn btn-secondary w-full">
          {t("step2.back")}
        </button>
      </div>
    </form>
  );
}
