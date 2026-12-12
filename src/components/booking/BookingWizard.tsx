"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { SiteHeader } from "@/components/Header";
import { HeroBanner } from "@/components/booking/HeroBanner";
import { ScheduleStep } from "@/components/booking/ScheduleStep";
import { DetailsStep } from "@/components/booking/DetailsStep";
import { ConfirmationStep } from "@/components/booking/ConfirmationStep";
import { ApiError, getJson, postJson } from "@/lib/client-api";
import { normalizeIndianMobile, parseServices } from "@/lib/validation";
import { NO_DOCUMENTS_TICKED, type DocumentTicks } from "@/components/booking/DocumentChecklist";
import {
  getSlot,
  RECOMMENDED_PACKAGE,
  type AddOnId,
  type Gender,
  STAY_KINDS,
  type PackageId,
  type SlotId,
  type StayKind,
  type TransportMode,
} from "@/lib/catalog";
import type { Booking } from "@/lib/booking";
import { isSlotPast, istToday } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useHistoryView } from "@/lib/history-view";
import { rememberBooking } from "@/lib/saved-bookings";

export interface StayChoice {
  enabled: boolean;
  headcount: string;
  days: string; // FULL_STAY only
}

const emptyStay = (): StayChoice => ({ enabled: false, headcount: "", days: "" });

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
  email: string; // optional
  stays: Record<StayKind, StayChoice>;
  transport: {
    enabled: boolean;
    mode: TransportMode | "";
    headcount: string;
    pickupPoint: string;
    dropPoint: string;
    preferredTime: string;
  };
  specialRequests: string;
  documents: DocumentTicks; // the checklist: every document must be ticked to continue
}

/** Builds the services part of the request from the form. Returns the server's error code when invalid. */
export function servicesFromForm(form: WizardForm) {
  const services = STAY_KINDS.filter((kind) => form.stays[kind].enabled).map((kind) => ({
    kind,
    headcount: Number(form.stays[kind].headcount),
    days: kind === "FULL_STAY" ? Number(form.stays[kind].days) : null,
  }));
  const transport =
    form.transport.enabled && form.transport.mode
      ? {
          mode: form.transport.mode,
          headcount: Number(form.transport.headcount),
          pickupPoint: form.transport.pickupPoint.trim(),
          dropPoint: form.transport.dropPoint.trim(),
          preferredTime: form.transport.preferredTime.trim(),
        }
      : null;
  const body = { services, transport, specialRequests: form.specialRequests.trim() };
  return { body, check: parseServices(body) };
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
  email: "",
  stays: { SEATING: emptyStay(), REFRESHMENT: emptyStay(), TEMPORARY_STAY: emptyStay(), FULL_STAY: emptyStay() },
  transport: { enabled: false, mode: "", headcount: "", pickupPoint: "", dropPoint: "", preferredTime: "" },
  specialRequests: "",
  documents: NO_DOCUMENTS_TICKED,
};

type StepView = "schedule" | "details" | "done";
const STEP_VIEWS: readonly StepView[] = ["schedule", "details", "done"];
const STEP_NUMBER: Record<StepView, 1 | 2 | 3> = { schedule: 1, details: 2, done: 3 };

export function BookingWizard() {
  const { tError } = useLanguage();
  const now = useNow();

  // Each step has its own history entry, so the device Back button returns to the previous step.
  const [step, goStep] = useHistoryView<StepView>("schedule", STEP_VIEWS);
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
  const servicesCheck = servicesFromForm(form).check;

  function patch(next: Partial<WizardForm>) {
    setForm((f) => ({ ...f, ...next }));
  }

  async function submitBooking() {
    if (otpRequired && !form.verificationToken) return;
    if (!arrivalSlot) {
      setError(tError("SLOT_PASSED"));
      goStep("schedule");
      return;
    }
    const services = servicesFromForm(form);
    if (!services.check.ok) {
      setError(tError(services.check.code));
      goStep("schedule");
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
        email: form.email.trim() || undefined,
        ...services.body,
        documents: form.documents,
      });
      setBooking(res.booking);
      // Remember it on this device so the family's history fills in automatically.
      rememberBooking(res.booking.bookingId, res.booking.phone);
      goStep("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "generic";
      if (code === "VERIFICATION_REQUIRED") {
        // Token expired: send the user back to re-verify their phone.
        patch({ verificationToken: null, verifiedPhone: null });
        goStep("details");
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
    goStep("schedule");
  }

  const current = STEP_NUMBER[step];

  return (
    <>
      <SiteHeader />
      <main className={`mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pt-5 ${step === "schedule" ? "pb-40" : "pb-12"}`}>
        {step === "schedule" && <HeroBanner otpRequired={otpRequired} />}
        <StepIndicator current={current} />

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {error}
          </div>
        )}

        {step === "schedule" && (
          <ScheduleStep
            form={scheduleForm}
            now={now}
            servicesError={servicesCheck.ok ? null : servicesCheck.code}
            documents={form.documents}
            onDocumentToggle={(id, value) => patch({ documents: { ...form.documents, [id]: value } })}
            onChange={patch}
            onContinue={() => {
              setError(null);
              goStep("details");
            }}
          />
        )}

        {step === "details" && (
          <DetailsStep
            otpRequired={otpRequired}
            form={form}
            onChange={patch}
            submitting={submitting}
            onBack={() => {
              setError(null);
              goStep("schedule");
            }}
            onSubmit={submitBooking}
            onError={setError}
          />
        )}

        {step === "done" && booking && <ConfirmationStep booking={booking} onNewBooking={startOver} />}
      </main>
    </>
  );
}

function StepIndicator({ current }: { current: 1 | 2 | 3 }) {
  const { t } = useLanguage();
  const steps: (1 | 2 | 3)[] = [1, 2, 3];
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Progress">
      {steps.map((s) => {
        const reached = s <= current;
        const active = s === current;
        return (
          <li key={s} className="flex flex-col gap-2">
            <span className={`h-1 rounded-full transition-colors ${reached ? "bg-brand" : "bg-line-soft"}`} />
            <span
              aria-current={active ? "step" : undefined}
              className={`text-xs font-medium ${active ? "text-ink" : "text-muted"}`}
            >
              <span className="mr-1 tabular-nums">{s}</span>
              {t(`steps.${s}` as const)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
