// Shared validation used by both the booking form (client) and the API routes (server).
import {
  BOOKABLE_DAYS_AHEAD,
  isAddOnId,
  isGender,
  isPackageId,
  isSlotId,
  isStayKind,
  isTransportMode,
  getSlot,
  type ServiceKind,
  type AddOnId,
  documentsComplete,
  type Gender,
  type PackageId,
  type SlotId,
} from "./catalog";
import type { ServiceRequest } from "./booking";
import { isBookableDate, isSlotPast, isValidYmd } from "./time";

export const MAX_NAME_LENGTH = 80;
export const MAX_HEADCOUNT = 200;
export const MAX_DAYS = 30;
export const MAX_PLACE_LENGTH = 200;
export const MAX_TIME_LENGTH = 80;
export const MAX_SPECIAL_REQUESTS = 1000;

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

export type ServiceInput = Omit<ServiceRequest, "status">;

export interface ServicesDraft {
  services: ServiceInput[];
  specialRequests: string;
}

export interface BookingDraft extends ServicesDraft {
  documentsConfirmed: boolean; // the family ticked every document in the checklist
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

function parseHeadcount(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= MAX_HEADCOUNT ? n : null;
}

/** Trimmed text, "" when absent, or null when it is not text or is too long. */
function cleanText(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > max ? null : trimmed;
}

/**
 * Checks one service request. `raw` uses the form field names: headcount, days, mode (transport only),
 * pickupPoint, dropPoint and preferredTime. Used by the booking form and by the coordinator's edits.
 */
export function parseServiceItem(kind: ServiceKind, raw: Record<string, unknown>): ValidationResult<ServiceInput> {
  const headcount = parseHeadcount(raw.headcount);
  if (headcount === null) return { ok: false, code: "HEADCOUNT_INVALID" };

  if (kind !== "TRANSPORT") {
    let days: number | null = null;
    if (kind === "FULL_STAY") {
      const d = Number(raw.days);
      if (!Number.isInteger(d) || d < 1 || d > MAX_DAYS) return { ok: false, code: "DAYS_INVALID" };
      days = d;
    }
    return {
      ok: true,
      value: { kind, transportMode: null, headcount, days, pickupPoint: "", dropPoint: "", preferredTime: "" },
    };
  }

  const mode = raw.mode;
  if (!isTransportMode(mode)) return { ok: false, code: "TRANSPORT_INVALID" };
  const pickupPoint = cleanText(raw.pickupPoint, MAX_PLACE_LENGTH);
  const dropPoint = cleanText(raw.dropPoint, MAX_PLACE_LENGTH);
  const preferredTime = cleanText(raw.preferredTime, MAX_TIME_LENGTH);
  if (pickupPoint === null || dropPoint === null || preferredTime === null) {
    return { ok: false, code: "SERVICE_TEXT_TOO_LONG" };
  }
  if (mode !== "DROP" && !pickupPoint) return { ok: false, code: "PICKUP_REQUIRED" };
  if (mode !== "PICKUP" && !dropPoint) return { ok: false, code: "DROP_REQUIRED" };

  return {
    ok: true,
    value: {
      kind: "TRANSPORT",
      transportMode: mode,
      headcount,
      days: null,
      pickupPoint: mode !== "DROP" ? pickupPoint : "",
      dropPoint: mode !== "PICKUP" ? dropPoint : "",
      preferredTime,
    },
  };
}

/**
 * Checks the optional seating/stay services, transport, and special requests.
 * Nothing here is priced. Used by the booking form (to enable Continue) and by POST /api/bookings.
 */
export function parseServices(body: Record<string, unknown>): ValidationResult<ServicesDraft> {
  const services: ServiceInput[] = [];

  const list = body.services ?? [];
  if (!Array.isArray(list)) return { ok: false, code: "SERVICE_INVALID" };
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "object") return { ok: false, code: "SERVICE_INVALID" };
    const s = item as Record<string, unknown>;
    if (!isStayKind(s.kind) || seen.has(s.kind)) return { ok: false, code: "SERVICE_INVALID" };
    seen.add(s.kind);
    const parsed = parseServiceItem(s.kind, s);
    if (!parsed.ok) return parsed;
    services.push(parsed.value);
  }

  const transport = body.transport;
  if (transport !== undefined && transport !== null) {
    if (typeof transport !== "object") return { ok: false, code: "TRANSPORT_INVALID" };
    const parsed = parseServiceItem("TRANSPORT", transport as Record<string, unknown>);
    if (!parsed.ok) return parsed;
    services.push(parsed.value);
  }

  const specialRequests = cleanText(body.specialRequests, MAX_SPECIAL_REQUESTS);
  if (specialRequests === null) return { ok: false, code: "SERVICE_TEXT_TOO_LONG" };

  return { ok: true, value: { services, specialRequests } };
}

/** Validates everything except the phone number (which comes from the verified token). */
export function validateBookingDraft(input: unknown, now: Date = new Date()): ValidationResult<BookingDraft> {
  if (!input || typeof input !== "object") return { ok: false, code: "INVALID_BODY" };
  const body = input as Record<string, unknown>;

  if (!documentsComplete(body.documents)) return { ok: false, code: "DOCUMENTS_REQUIRED" };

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

  const services = parseServices(body);
  if (!services.ok) return services;

  return {
    ok: true,
    value: {
      documentsConfirmed: true,
      bookerName,
      arrivalDate: body.arrivalDate,
      arrivalSlot: body.arrivalSlot,
      packageId: body.packageId,
      addOns,
      deceasedName,
      deceasedAge,
      deceasedGender: body.deceasedGender,
      ...services.value,
    },
  };
}
