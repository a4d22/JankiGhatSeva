import {
  LEGACY_ROOM_ADDON,
  isAddOnId,
  type AddOnId,
  type BookingStatus,
  type FamilyCancelReason,
  type Gender,
  type PackageId,
  type ServiceKind,
  type ServiceStatus,
  type SlotId,
  type SupportOption,
  type TransportMode,
} from "./catalog";

/** A family's request to cancel, waiting for the coordinator to approve or decline it. */
export interface CancelRequest {
  reason: FamilyCancelReason;
  note: string; // only meaningful when reason is OTHER
  at: string; // ISO timestamp
}

/** One amount received (positive) or a correction (negative, with a note). Never edited or deleted. */
export interface Payment {
  amount: number; // rupees
  at: string; // ISO timestamp
  note: string;
}

/**
 * A seating/stay or transport request made at booking time. Nothing here carries a price:
 * the coordinator discusses it with the family and sets any charge through the estimate.
 */
export interface ServiceRequest {
  kind: ServiceKind;
  option: SupportOption | null; // SUPPORT only
  transportMode: TransportMode | null; // TRANSPORT only
  headcount: number; // people who need the service or ride
  days: number | null; // SUPPORT full_service only
  pickupPoint: string; // TRANSPORT: PICKUP and BOTH
  dropPoint: string; // TRANSPORT: DROP and BOTH
  preferredTime: string; // TRANSPORT: free text, optional
  status: ServiceStatus;
}

export interface Booking {
  bookingId: string; // JGS-YYYY-XXXX (partition key)
  status: BookingStatus;
  arrivalDate: string; // YYYY-MM-DD in IST (GSI partition key)
  arrivalSlot: SlotId; // (GSI sort key)
  bookerName: string;
  phone: string; // 10-digit Indian mobile
  phoneVerified: boolean; // true only when the number passed OTP verification
  email: string | null; // optional; stored for later status updates, not sent yet
  cancelRequest?: CancelRequest | null; // pending family request, if any
  deceasedName: string;
  deceasedAge: number;
  deceasedGender: Gender;
  packageId: PackageId;
  addOns: AddOnId[];
  estimatedTotal: number; // the estimate made at booking time. Never changed.
  currentEstimate: number; // the estimate now in use; the coordinator revises it after discussion
  payments: Payment[];
  services: ServiceRequest[];
  specialRequests: string; // the family's own words about anything else they need
  coordinatorNotes: string; // internal, never shown to families
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Fields a coordinator may change through PATCH /api/admin/bookings/[id]. */
export interface BookingPatch {
  status?: BookingStatus;
  coordinatorNotes?: string;
  cancelRequest?: CancelRequest | null; // null clears a pending request
  currentEstimate?: number;
  payments?: Payment[];
  services?: ServiceRequest[];
  updatedAt: string;
}

/** Total received so far, counting corrections. */
export function amountPaid(payments: readonly Payment[]): number {
  return payments.reduce((sum, p) => sum + p.amount, 0);
}

/** Positive: family still owes. Zero: paid in full. Negative: refund due. */
export function balanceOf(booking: Pick<Booking, "currentEstimate" | "payments">): number {
  return booking.currentEstimate - amountPaid(booking.payments);
}

/** A booking as it may be stored by older versions of the app. */
export type StoredBooking = Omit<Booking, "payments" | "services" | "currentEstimate" | "specialRequests" | "addOns"> & {
  addOns: string[];
  advancePaid?: number;
  payments?: Payment[];
  services?: ServiceRequest[];
  currentEstimate?: number;
  specialRequests?: string;
};

/**
 * Reads a stored booking into the current shape. Older records had one advance number and a room add-on.
 * Nothing is rewritten in storage: the change only applies when the record is read.
 */
export function normalizeBooking(raw: StoredBooking): Booking {
  const { advancePaid, ...rest } = raw;
  const addOns = raw.addOns.filter(isAddOnId);

  const payments: Payment[] =
    raw.payments ??
    (advancePaid && advancePaid > 0
      ? [{ amount: advancePaid, at: raw.updatedAt, note: "Recorded before payment history" }]
      : []);

  const services: ServiceRequest[] = [...(raw.services ?? [])];
  if (raw.addOns.includes(LEGACY_ROOM_ADDON) && !services.some((s) => s.kind === "SUPPORT")) {
    services.push({
      kind: "SUPPORT",
      option: "full_service",
      transportMode: null,
      headcount: 1,
      days: 1,
      pickupPoint: "",
      dropPoint: "",
      preferredTime: "",
      status: "REQUESTED",
    });
  }

  return {
    ...rest,
    addOns,
    payments,
    services,
    currentEstimate: raw.currentEstimate ?? raw.estimatedTotal,
    specialRequests: raw.specialRequests ?? "",
  };
}
