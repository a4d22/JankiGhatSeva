// Shared validation used by both the booking form (client) and the API routes (server).
import {
  BOOKABLE_DAYS_AHEAD,
  isAddOnId,
  isGender,
  isPackageId,
  isSlotId,
  getSlot,
  type AddOnId,
  type Gender,
  type PackageId,
  type SlotId,
} from "./catalog";
import { isBookableDate, isSlotPast, isValidYmd } from "./time";

export const MAX_NAME_LENGTH = 80;

/** Keeps digits only and strips a +91 / 91 / 0 prefix, leaving the 10-digit subscriber number. */
export function normalizeIndianMobile(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

export function isValidIndianMobile(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits);
}

export function isValidOtp(otp: string): boolean {
  return /^\d{4,8}$/.test(otp);
}

export interface BookingDraft {
  bookerName: string;
  arrivalDate: string;
  arrivalSlot: SlotId;
  packageId: PackageId;
  addOns: AddOnId[];
  deceasedName: string;
  deceasedAge: number;
  deceasedGender: Gender;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; code: string };

/** Validates everything except the phone number (which comes from the verified token). */
export function validateBookingDraft(input: unknown, now: Date = new Date()): ValidationResult<BookingDraft> {
  if (!input || typeof input !== "object") return { ok: false, code: "INVALID_BODY" };
  const body = input as Record<string, unknown>;

  const bookerName = typeof body.bookerName === "string" ? body.bookerName.trim() : "";
  if (bookerName.length < 2 || bookerName.length > MAX_NAME_LENGTH) return { ok: false, code: "NAME_REQUIRED" };

  const deceasedName = typeof body.deceasedName === "string" ? body.deceasedName.trim() : "";
  if (deceasedName.length < 2 || deceasedName.length > MAX_NAME_LENGTH) {
    return { ok: false, code: "DECEASED_NAME_REQUIRED" };
  }

  const deceasedAge = Number(body.deceasedAge);
  if (!Number.isInteger(deceasedAge) || deceasedAge < 0 || deceasedAge > 130) {
    return { ok: false, code: "DECEASED_AGE_INVALID" };
  }

  if (!isGender(body.deceasedGender)) return { ok: false, code: "GENDER_INVALID" };

  if (!isValidYmd(body.arrivalDate) || !isBookableDate(body.arrivalDate, BOOKABLE_DAYS_AHEAD, now)) {
    return { ok: false, code: "DATE_OUT_OF_RANGE" };
  }

  if (!isSlotId(body.arrivalSlot)) return { ok: false, code: "SLOT_INVALID" };
  if (isSlotPast(body.arrivalDate, getSlot(body.arrivalSlot).startMinutes, now)) {
    return { ok: false, code: "SLOT_PASSED" };
  }

  if (!isPackageId(body.packageId)) return { ok: false, code: "PACKAGE_INVALID" };

  const rawAddOns = Array.isArray(body.addOns) ? body.addOns : [];
  if (!rawAddOns.every(isAddOnId)) return { ok: false, code: "ADDON_INVALID" };
  const addOns = Array.from(new Set(rawAddOns as AddOnId[]));

  return {
    ok: true,
    value: {
      bookerName,
      arrivalDate: body.arrivalDate,
      arrivalSlot: body.arrivalSlot,
      packageId: body.packageId,
      addOns,
      deceasedName,
      deceasedAge,
      deceasedGender: body.deceasedGender,
    },
  };
}
