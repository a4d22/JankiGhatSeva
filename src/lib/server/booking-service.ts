import { randomInt } from "node:crypto";
import { computeEstimatedTotal, type BookingStatus } from "../catalog";
import type { Booking, BookingPatch } from "../booking";
import { BookingIdConflictError, getBookingStore } from "../db";
import { notifyNewBookingEmail } from "./notify-email";
import { istToday } from "../time";
import type { BookingDraft } from "../validation";

// Unambiguous characters only (no 0/O, 1/I/L), so IDs can be read aloud over the phone.
const ID_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const ID_SUFFIX_LENGTH = 4;
const MAX_ID_ATTEMPTS = 5;

function generateBookingId(year: string): string {
  let suffix = "";
  for (let i = 0; i < ID_SUFFIX_LENGTH; i++) {
    suffix += ID_ALPHABET[randomInt(ID_ALPHABET.length)];
  }
  return `JGS-${year}-${suffix}`;
}

/** Fire-and-forget POST to an optional coordinator webhook (e.g. WhatsApp/Slack relay). */
export function notifyCoordinator(event: string, data: Record<string, unknown>): void {
  const url = process.env.COORDINATOR_WEBHOOK_URL;
  if (!url) return;
  void fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, sentAt: new Date().toISOString(), ...data }),
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  }).catch((err: unknown) => {
    console.error("[webhook] delivery failed:", err instanceof Error ? err.message : err);
  });
}

export async function createBooking(
  phone: string,
  phoneVerified: boolean,
  draft: BookingDraft,
  now: Date = new Date(),
): Promise<Booking> {
  const store = getBookingStore();
  const timestamp = now.toISOString();
  const year = istToday(now).slice(0, 4);

  const fields = {
    status: "NEW_PENDING_CALL" as BookingStatus,
    arrivalDate: draft.arrivalDate,
    arrivalSlot: draft.arrivalSlot,
    bookerName: draft.bookerName,
    phone,
    phoneVerified,
    deceasedName: draft.deceasedName,
    deceasedAge: draft.deceasedAge,
    deceasedGender: draft.deceasedGender,
    packageId: draft.packageId,
    addOns: draft.addOns,
    // Recomputed on the server: never trust a client-supplied total.
    estimatedTotal: computeEstimatedTotal(draft.packageId, draft.addOns),
    advancePaid: 0,
    coordinatorNotes: "",
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    const booking: Booking = { bookingId: generateBookingId(year), ...fields };
    try {
      await store.create(booking);
      console.info(`[booking] created ${booking.bookingId} (${store.kind})`);
      // Awaited (not fire-and-forget) so serverless runtimes do not stop it early. Never throws.
      await notifyNewBookingEmail(booking);
      notifyCoordinator("booking.created", {
        bookingId: booking.bookingId,
        arrivalDate: booking.arrivalDate,
        arrivalSlot: booking.arrivalSlot,
        bookerName: booking.bookerName,
        phone: booking.phone,
        phoneVerified: booking.phoneVerified,
        packageId: booking.packageId,
        addOns: booking.addOns,
        estimatedTotal: booking.estimatedTotal,
      });
      return booking;
    } catch (err) {
      if (err instanceof BookingIdConflictError) continue;
      throw err;
    }
  }
  throw new Error("Could not allocate a unique booking ID");
}

export async function updateBooking(bookingId: string, patch: Omit<BookingPatch, "updatedAt">): Promise<Booking | null> {
  return getBookingStore().update(bookingId, { ...patch, updatedAt: new Date().toISOString() });
}

/** Permanently removes a booking. There is no undo. */
export async function deleteBooking(bookingId: string): Promise<boolean> {
  const deleted = await getBookingStore().delete(bookingId);
  if (deleted) console.info(`[booking] deleted ${bookingId}`);
  return deleted;
}
