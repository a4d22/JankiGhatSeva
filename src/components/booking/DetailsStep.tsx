"use client";

import { useEffect, useState } from "react";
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

  const inputClass =
    "min-h-14 w-full rounded-xl border-2 border-line bg-white px-4 text-lg text-ink placeholder:text-stone-400 focus:border-brand focus:outline-none disabled:bg-stone-100 disabled:text-stone-500";

  return (
    <form
      className="flex flex-col gap-7"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) onSubmit();
      }}
    >
      {/* Contact + OTP */}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold text-ink">{t("step2.title")}</h2>

        <div className="flex flex-col gap-2">
          <label htmlFor="booker-name" className="text-sm font-semibold text-muted">
            {t("step2.bookerName")} *
          </label>
          <input
            id="booker-name"
            className={inputClass}
            autoComplete="name"
            maxLength={MAX_NAME_LENGTH}
            value={form.bookerName}
            onChange={(e) => onChange({ bookerName: e.target.value })}
            disabled={phoneLocked}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="mobile" className="text-sm font-semibold text-muted">
            {t("step2.mobile")} *
          </label>
          <div className="flex gap-2">
            <input
              id="mobile"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              className={`${inputClass} flex-1`}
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
                className="min-h-14 shrink-0 rounded-xl bg-brand px-4 text-base font-bold text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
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

        {!otpRequired ? (
          <p className="text-sm text-muted">{t("step2.otpOffNote")}</p>
        ) : verified ? (
          <div className="flex items-center justify-between rounded-xl border-2 border-green-300 bg-green-50 px-4 py-3">
            <span className="font-semibold text-green-800">{t("step2.verified")}</span>
            <button
              type="button"
              onClick={() => onChange({ verifiedPhone: null, verificationToken: null })}
              className="text-sm font-semibold text-brand underline"
            >
              {t("step2.changeNumber")}
            </button>
          </div>
        ) : (
          otpRequested && (
            <div className="flex flex-col gap-3 rounded-xl border-2 border-line bg-white p-4">
              <p className="text-sm text-muted">
                {t("step2.otpSentTo", { phone: sentTo ?? phone })}
                {testMode && <span className="ml-1 font-semibold text-brand">· {t("step2.testMode")}</span>}
              </p>
              <label htmlFor="otp" className="text-sm font-semibold text-muted">
                {t("step2.otpLabel")}
              </label>
              <div className="flex gap-2">
                <input
                  id="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  className={`${inputClass} flex-1 tracking-[0.3em]`}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                />
                <button
                  type="button"
                  onClick={verifyOtp}
                  disabled={otpInput.length < 4 || verifying}
                  className="min-h-14 shrink-0 rounded-xl bg-ink px-4 text-base font-bold text-white disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
                >
                  {verifying ? t("step2.submitting") : t("step2.verifyOtp")}
                </button>
              </div>
            </div>
          )
        )}
      </section>

      {/* Deceased details: unlocked after OTP verification */}
      <section
        aria-labelledby="deceased-heading"
        className={`flex flex-col gap-4 transition-opacity ${unlocked ? "" : "opacity-60"}`}
      >
        <div>
          <h2 id="deceased-heading" className="text-lg font-bold text-ink">
            {t("step2.deceasedTitle")}
          </h2>
          {!unlocked && (
            <p className="text-sm text-muted">{t(otpRequired ? "step2.deceasedLocked" : "step2.phoneFirst")}</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="deceased-name" className="text-sm font-semibold text-muted">
            {t("step2.deceasedName")} *
          </label>
          <input
            id="deceased-name"
            className={inputClass}
            maxLength={MAX_NAME_LENGTH}
            value={form.deceasedName}
            onChange={(e) => onChange({ deceasedName: e.target.value })}
            disabled={!unlocked}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="deceased-age" className="text-sm font-semibold text-muted">
            {t("step2.age")} *
          </label>
          <input
            id="deceased-age"
            type="number"
            inputMode="numeric"
            min={0}
            max={130}
            className={inputClass}
            value={form.deceasedAge}
            onChange={(e) => onChange({ deceasedAge: e.target.value })}
            disabled={!unlocked}
          />
        </div>

        <fieldset className="flex flex-col gap-2" disabled={!unlocked}>
          <legend className="mb-2 text-sm font-semibold text-muted">{t("step2.gender")} *</legend>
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
                  className={`min-h-14 rounded-xl border-2 px-2 text-base font-semibold transition-colors disabled:cursor-not-allowed ${
                    active ? "border-brand bg-brand text-white" : "border-line bg-white text-ink"
                  }`}
                >
                  {t(`gender.${g}`)}
                </button>
              );
            })}
          </div>
        </fieldset>
      </section>

      <p className="rounded-xl bg-brand-soft px-4 py-3 text-sm leading-relaxed text-ink">{t("step2.payment")}</p>

      <div className="flex flex-col gap-3">
        <button
          type="submit"
          disabled={!canSubmit}
          className="min-h-16 w-full rounded-xl bg-brand px-6 text-lg font-bold text-white shadow-sm transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
        >
          {submitting ? t("step2.submitting") : t("step2.confirm")}
        </button>
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="min-h-14 w-full rounded-xl border-2 border-line bg-white text-base font-semibold text-ink"
        >
          {t("step2.back")}
        </button>
      </div>
    </form>
  );
}
