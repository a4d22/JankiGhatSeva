import type { AddOnId, BookingStatus, Gender, PackageId, SlotId } from "./catalog";

export interface Booking {
  bookingId: string; // JGS-YYYY-XXXX (partition key)
  status: BookingStatus;
  arrivalDate: string; // YYYY-MM-DD in IST (GSI partition key)
  arrivalSlot: SlotId; // (GSI sort key)
  bookerName: string;
  phone: string; // 10-digit Indian mobile
  phoneVerified: boolean; // true only when the number passed OTP verification
  email: string | null; // optional; stored for later status updates, not sent yet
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
  updatedAt: string;
}
