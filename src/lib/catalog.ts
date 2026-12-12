// Single source of truth for packages, add-ons, slots and prices.
// Prices are PLACEHOLDERS until Janki Niwas confirms the final tariff.
// Safe to import from both client and server code.
import type { DictKey } from "./i18n";

export const PACKAGE_IDS = ["essential", "complete"] as const;
export type PackageId = (typeof PACKAGE_IDS)[number];

export const ADDON_IDS = ["premium_wood", "asthi_visarjan"] as const;
export type AddOnId = (typeof ADDON_IDS)[number];

/** Old add-on, replaced by the support services below. Only used to read older bookings. */
export const LEGACY_ROOM_ADDON = "janki_niwas_room";

/** Seating and stay services. Each one is a separate request. A family may choose several. Not priced online. */
export const STAY_KINDS = ["SEATING", "REFRESHMENT", "TEMPORARY_STAY", "FULL_STAY"] as const;
export type StayKind = (typeof STAY_KINDS)[number];

/** Transport is for people only. The body is never carried. */
export const TRANSPORT_MODES = ["PICKUP", "DROP", "BOTH"] as const;
export type TransportMode = (typeof TRANSPORT_MODES)[number];

export const SERVICE_KINDS = [...STAY_KINDS, "TRANSPORT"] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

/** URL segment for each service in the admin API (lowercase, so the path reads clearly). */
export const SERVICE_PATHS: Record<ServiceKind, string> = {
  SEATING: "seating",
  REFRESHMENT: "refreshment",
  TEMPORARY_STAY: "temporary-stay",
  FULL_STAY: "full-stay",
  TRANSPORT: "transport",
};

export function serviceKindFromPath(segment: string): ServiceKind | null {
  return SERVICE_KINDS.find((kind) => SERVICE_PATHS[kind] === segment) ?? null;
}

export const SERVICE_STATUSES = ["REQUESTED", "CONFIRMED", "DECLINED"] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export function isStayKind(value: unknown): value is StayKind {
  return typeof value === "string" && (STAY_KINDS as readonly string[]).includes(value);
}

export function isTransportMode(value: unknown): value is TransportMode {
  return typeof value === "string" && (TRANSPORT_MODES as readonly string[]).includes(value);
}

export function isServiceKind(value: unknown): value is ServiceKind {
  return typeof value === "string" && (SERVICE_KINDS as readonly string[]).includes(value);
}

export function isServiceStatus(value: unknown): value is ServiceStatus {
  return typeof value === "string" && (SERVICE_STATUSES as readonly string[]).includes(value);
}

export const GENDERS = ["Male", "Female", "Other"] as const;
export type Gender = (typeof GENDERS)[number];

export const BOOKING_STATUSES = [
  "NEW_PENDING_CALL",
  "DISCUSSING_WITH_FAMILY",
  "CONFIRMED_ADVANCE_PAID",
  "ARRIVED_COMPLETED",
  "CANCELLED",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** 2-hour arrival windows. `startMinutes` is minutes after midnight IST. */
export const SLOTS = [
  { id: "06:00-08:00", label: "06:00 AM - 08:00 AM", startMinutes: 6 * 60 },
  { id: "08:00-10:00", label: "08:00 AM - 10:00 AM", startMinutes: 8 * 60 },
  { id: "10:00-12:00", label: "10:00 AM - 12:00 PM", startMinutes: 10 * 60 },
  { id: "12:00-14:00", label: "12:00 PM - 02:00 PM", startMinutes: 12 * 60 },
  { id: "14:00-16:00", label: "02:00 PM - 04:00 PM", startMinutes: 14 * 60 },
  { id: "16:00-18:00", label: "04:00 PM - 06:00 PM", startMinutes: 16 * 60 },
  { id: "18:00-22:00", label: "06:00 PM - 10:00 PM", startMinutes: 18 * 60 },
] as const;
export type SlotId = (typeof SLOTS)[number]["id"];

export const PACKAGE_PRICE: Record<PackageId, number> = {
  essential: 4500,
  complete: 8500,
};

export const ADDON_PRICE: Record<AddOnId, number> = {
  premium_wood: 1500,
  asthi_visarjan: 1100,
};

/** Itemised inclusions shown on each package card (keys live in src/lib/i18n.ts). */
export const PACKAGE_ITEMS: Record<PackageId, DictKey[]> = {
  essential: ["item.woodPyre", "item.register"],
  complete: ["item.woodPyre", "item.kit", "item.pandit", "item.register"],
};

export const RECOMMENDED_PACKAGE: PackageId = "complete";

/** Fixed reasons for cancelling or removing a booking. Families see these, so the wording is neutral. */
export const REASON_CODES = [
  "REQUESTED_BY_FAMILY",
  "DATE_UNAVAILABLE",
  "NOT_REACHABLE",
  "ADVANCE_NOT_RECEIVED",
  "SERVICE_UNAVAILABLE",
  "DUPLICATE_OR_ERROR",
  "OTHER",
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export function isReasonCode(value: unknown): value is ReasonCode {
  return typeof value === "string" && (REASON_CODES as readonly string[]).includes(value);
}

/** Reasons a family gives when they ask to cancel. The coordinator confirms before anything is cancelled. */
export const FAMILY_CANCEL_REASONS = ["PLANS_CHANGED", "DATE_CHANGED", "ARRANGED_ELSEWHERE", "OTHER"] as const;
export type FamilyCancelReason = (typeof FAMILY_CANCEL_REASONS)[number];

export function isFamilyCancelReason(value: unknown): value is FamilyCancelReason {
  return typeof value === "string" && (FAMILY_CANCEL_REASONS as readonly string[]).includes(value);
}

export const ENQUIRY_CATEGORIES = ["BOOKING_QUERY", "CHANGE_REQUEST", "OTHER"] as const;
export type EnquiryCategory = (typeof ENQUIRY_CATEGORIES)[number];

export const ENQUIRY_STATUSES = ["NEW", "REPLIED", "CLOSED"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export function isEnquiryCategory(value: unknown): value is EnquiryCategory {
  return typeof value === "string" && (ENQUIRY_CATEGORIES as readonly string[]).includes(value);
}

export function isEnquiryStatus(value: unknown): value is EnquiryStatus {
  return typeof value === "string" && (ENQUIRY_STATUSES as readonly string[]).includes(value);
}
export const BOOKABLE_DAYS_AHEAD = 7;

export function isPackageId(value: unknown): value is PackageId {
  return typeof value === "string" && (PACKAGE_IDS as readonly string[]).includes(value);
}

export function isAddOnId(value: unknown): value is AddOnId {
  return typeof value === "string" && (ADDON_IDS as readonly string[]).includes(value);
}

export function isGender(value: unknown): value is Gender {
  return typeof value === "string" && (GENDERS as readonly string[]).includes(value);
}

export function isSlotId(value: unknown): value is SlotId {
  return typeof value === "string" && SLOTS.some((slot) => slot.id === value);
}

export function getSlot(id: SlotId) {
  const slot = SLOTS.find((s) => s.id === id);
  if (!slot) throw new Error(`Unknown slot ${id}`);
  return slot;
}

export function computeEstimatedTotal(packageId: PackageId, addOns: readonly AddOnId[]): number {
  return addOns.reduce((sum, addOn) => sum + ADDON_PRICE[addOn], PACKAGE_PRICE[packageId]);
}

/** Amount collected at booking that is never refunded. Placeholder until Janki Niwas confirms it. */
export const NON_REFUNDABLE_BOOKING_FEE = 100;

export const OTHER_NEEDS_STATUSES = ["OPEN", "ARRANGED", "NOT_POSSIBLE"] as const;
export type OtherNeedsStatus = (typeof OTHER_NEEDS_STATUSES)[number];

export function isOtherNeedsStatus(value: unknown): value is OtherNeedsStatus {
  return typeof value === "string" && (OTHER_NEEDS_STATUSES as readonly string[]).includes(value);
}

export const REFUND_TYPES = ["FULL", "PARTIAL"] as const;
export type RefundType = (typeof REFUND_TYPES)[number];

export function isRefundType(value: unknown): value is RefundType {
  return typeof value === "string" && (REFUND_TYPES as readonly string[]).includes(value);
}

/** Documents the family must confirm they have ready before a booking can continue. */
export const DOCUMENT_IDS = ["deathNote", "deceasedId", "bookerId"] as const;
export type DocumentId = (typeof DOCUMENT_IDS)[number];

/** True only when every required document is confirmed. */
export function documentsComplete(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const ticked = value as Record<string, unknown>;
  return DOCUMENT_IDS.every((id) => ticked[id] === true);
}
