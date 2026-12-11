"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { SiteHeader } from "@/components/Header";
import { HeroBanner } from "@/components/booking/HeroBanner";
import { ScheduleStep } from "@/components/booking/ScheduleStep";
import { DetailsStep } from "@/components/booking/DetailsStep";
import { ConfirmationStep } from "@/components/booking/ConfirmationStep";
import { ApiError, getJson, postJson } from "@/lib/client-api";
import { normalizeIndianMobile } from "@/lib/validation";
import { getSlot, RECOMMENDED_PACKAGE, type AddOnId, type Gender, type PackageId, type SlotId } from "@/lib/catalog";
import type { Booking } from "@/lib/booking";
import { isSlotPast, istToday } from "@/lib/time";
import { useNow } from "@/lib/use-now";

export interface WizardForm {
  arrivalDate: string;
  arrivalSlot: SlotId | "";
  packageId: PackageId;
  addOns: AddOnId[];
  bookerName: string;
  phone: string;
  verifiedPhone: string | null; // normalized number that passed OTP
  verificationToken: string | null;
  deceasedName: string;
  deceasedAge: string;
  deceasedGender: Gender | "";
}

const EMPTY_FORM: WizardForm = {
  arrivalDate: "",
  arrivalSlot: "",
  packageId: RECOMMENDED_PACKAGE,
  addOns: [],
  bookerName: "",
  phone: "",
  verifiedPhone: null,
  verificationToken: null,
  deceasedName: "",
  deceasedAge: "",
  deceasedGender: "",
};

type Step = 1 | 2 | 3;

export function BookingWizard() {
  const { tError } = useLanguage();
  const now = useNow();

  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<WizardForm>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  // Defaults to true (the secure setting) until the server says otherwise.
  const [otpRequired, setOtpRequired] = useState(true);

  useEffect(() => {
    getJson<{ otpRequired: boolean }>("/api/config")
      .then((res) => setOtpRequired(res.otpRequired))
      .catch(() => {
        // Keep the secure default if the config cannot be read.
      });
  }, []);

  // Derived during render (not stored): today (IST) is the default arrival date, and a window
  // whose start time has already passed is treated as unselected.
  const arrivalDate = form.arrivalDate || (now ? istToday(now) : "");
  const slotOpen = Boolean(
    now && form.arrivalSlot && arrivalDate && !isSlotPast(arrivalDate, getSlot(form.arrivalSlot).startMinutes, now),
  );
  const arrivalSlot: SlotId | "" = slotOpen && form.arrivalSlot ? form.arrivalSlot : "";
  const scheduleForm: WizardForm = { ...form, arrivalDate, arrivalSlot };

  function patch(next: Partial<WizardForm>) {
    setForm((f) => ({ ...f, ...next }));
  }

  async function submitBooking() {
    if (otpRequired && !form.verificationToken) return;
    if (!arrivalSlot) {
      setError(tError("SLOT_PASSED"));
      setStep(1);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await postJson<{ booking: Booking }>("/api/bookings", {
        verificationToken: form.verificationToken,
        // Only sent when OTP is off. With OTP on, the number comes from the verified token.
        phone: otpRequired ? undefined : normalizeIndianMobile(form.phone),
        bookerName: form.bookerName.trim(),
        arrivalDate,
        arrivalSlot,
        packageId: form.packageId,
        addOns: form.addOns,
        deceasedName: form.deceasedName.trim(),
        deceasedAge: Number(form.deceasedAge),
        deceasedGender: form.deceasedGender,
      });
      setBooking(res.booking);
      setStep(3);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "generic";
      if (code === "VERIFICATION_REQUIRED") {
        // Token expired: send the user back to re-verify their phone.
        patch({ verificationToken: null, verifiedPhone: null });
        setStep(2);
      }
      setError(tError(code));
    } finally {
      setSubmitting(false);
    }
  }

  function startOver() {
    setForm(EMPTY_FORM);
    setBooking(null);
    setError(null);
    setStep(1);
  }

  return (
    <>
      <SiteHeader />
      <main className={`mx-auto w-full max-w-lg flex-1 px-4 pt-5 ${step === 1 ? "pb-40" : "pb-12"}`}>
        {step === 1 && <HeroBanner otpRequired={otpRequired} />}
        <StepIndicator current={step} />

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-800"
          >
            {error}
          </div>
        )}

        {step === 1 && (
          <ScheduleStep
            form={scheduleForm}
            now={now}
            onChange={patch}
            onContinue={() => {
              setError(null);
              setStep(2);
            }}
          />
        )}

        {step === 2 && (
          <DetailsStep
            otpRequired={otpRequired}
            form={form}
            onChange={patch}
            submitting={submitting}
            onBack={() => {
              setError(null);
              setStep(1);
            }}
            onSubmit={submitBooking}
            onError={setError}
          />
        )}

        {step === 3 && booking && <ConfirmationStep booking={booking} onNewBooking={startOver} />}
      </main>
    </>
  );
}

function StepIndicator({ current }: { current: Step }) {
  const { t } = useLanguage();
  const steps: Step[] = [1, 2, 3];
  return (
    <ol className="mb-6 flex items-center gap-2" aria-label="Progress">
      {steps.map((s) => {
        const done = s < current;
        const active = s === current;
        return (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span
              aria-current={active ? "step" : undefined}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                active || done ? "bg-brand text-white" : "bg-stone-200 text-muted"
              }`}
            >
              {s}
            </span>
            <span className={`truncate text-sm font-semibold ${active ? "text-ink" : "text-muted"}`}>
              {t(`steps.${s}` as const)}
            </span>
            {s < 3 && <span className={`h-0.5 flex-1 rounded ${done ? "bg-brand" : "bg-line"}`} />}
          </li>
        );
      })}
    </ol>
  );
}
