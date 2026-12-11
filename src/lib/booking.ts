import type { AddOnId, BookingStatus, FamilyCancelReason, Gender, PackageId, SlotId } from "./catalog";

/** A family's request to cancel, waiting for the coordinator to approve or decline it. */
export interface CancelRequest {
  reason: FamilyCancelReason;
  note: string; // only meaningful when reason is OTHER
  at: string; // ISO timestamp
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
  estimatedTotal: number;
  advancePaid: number;
  coordinatorNotes: string;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Fields a coordinator may change through PATCH /api/admin/bookings/[id]. */
export interface BookingPatch {
  status?: BookingStatus;
  advancePaid?: number;
  coordinatorNotes?: string;
  cancelRequest?: CancelRequest | null; // null clears a pending request
  updatedAt: string;
}
