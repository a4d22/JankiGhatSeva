import type { Booking, BookingPatch } from "../booking";

export type StorageKind = "local" | "dynamodb";

export class BookingIdConflictError extends Error {
  constructor(bookingId: string) {
    super(`Booking ID already exists: ${bookingId}`);
    this.name = "BookingIdConflictError";
  }
}

/** Storage contract shared by the DynamoDB store and the local JSON store. */
export interface BookingStore {
  readonly kind: StorageKind;
  /** Throws BookingIdConflictError if the bookingId is already taken. */
  create(booking: Booking): Promise<void>;
  get(bookingId: string): Promise<Booking | null>;
  /** Bookings for one IST arrival date (uses the ArrivalDateIndex GSI on DynamoDB). */
  listByDate(arrivalDate: string): Promise<Booking[]>;
  listAll(): Promise<Booking[]>;
  /** Returns the updated booking, or null if it does not exist. */
  update(bookingId: string, patch: BookingPatch): Promise<Booking | null>;
  /** Returns true if a booking was deleted, false if it did not exist. */
  delete(bookingId: string): Promise<boolean>;
}
