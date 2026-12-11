import { randomInt } from "node:crypto";
import { computeEstimatedTotal, type BookingStatus, type ReasonCode } from "../catalog";
import type { Booking, BookingPatch } from "../booking";
import { BookingIdConflictError, getBookingStore } from "../db";
import { istToday } from "../time";
import type { BookingDraft } from "../validation";
import { notifyNewBookingEmail } from "./notify-email";
import { logBookingEvent } from "./log-service";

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

/** Logging must never stop a booking or an admin action. Failures are logged and skipped. */
async function safeLog(...args: Parameters<typeof logBookingEvent>): Promise<void> {
  try {
    await logBookingEvent(...args);
  } catch (err) {
    console.error("[log] write failed:", err instanceof Error ? err.message : err);
  }
}

export async function createBooking(
  phone: string,
  phoneVerified: boolean,
  draft: BookingDraft,
  email: string | null,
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
    email,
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

      await safeLog(booking.bookingId, "CREATED", "system", {
        arrivalDate: booking.arrivalDate,
        arrivalSlot: booking.arrivalSlot,
        packageId: booking.packageId,
        addOns: booking.addOns.join(","),
        estimatedTotal: booking.estimatedTotal,
      }, phone);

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

export interface AdminUpdateInput {
  status?: BookingStatus;
  advancePaid?: number;
  coordinatorNotes?: string;
  /** Required when status is CANCELLED. */
  reason?: ReasonCode;
  note?: string;
}

/**
 * Applies a coordinator update and logs what changed. Notes are internal and are not logged.
 * The caller must already have checked that a cancellation has a reason.
 */
export async function adminUpdateBooking(bookingId: string, input: AdminUpdateInput): Promise<Booking | null> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return null;

  const patch: Omit<BookingPatch, "updatedAt"> = {};
  if (input.status !== undefined) patch.status = input.status;
  if (input.advancePaid !== undefined) patch.advancePaid = input.advancePaid;
  if (input.coordinatorNotes !== undefined) patch.coordinatorNotes = input.coordinatorNotes;

  const updated = await store.update(bookingId, { ...patch, updatedAt: new Date().toISOString() });
  if (!updated) return null;

  if (input.status !== undefined && input.status !== before.status) {
    if (input.status === "CANCELLED") {
      await safeLog(bookingId, "CANCELLED", "coordinator", {
        reason: input.reason ?? null,
        note: input.reason === "OTHER" ? (input.note ?? null) : null,
      }, before.phone);
    } else {
      await safeLog(bookingId, "STATUS", "coordinator", { status: input.status }, before.phone);
    }
  }

  if (input.advancePaid !== undefined && input.advancePaid !== before.advancePaid) {
    await safeLog(bookingId, "ADVANCE", "coordinator", { amount: input.advancePaid }, before.phone);
  }

  return updated;
}

/**
 * Removes a booking from the working list. The removal, its reason and any note stay in the log.
 * Returns false if the booking does not exist.
 */
export async function removeBooking(bookingId: string, reason: ReasonCode, note: string | null): Promise<boolean> {
  const store = getBookingStore();
  const existing = await store.get(bookingId);
  if (!existing) return false;

  // Log first, so the record of the removal exists even if the delete step fails afterwards.
  await safeLog(bookingId, "REMOVED", "coordinator", {
    reason,
    note: reason === "OTHER" ? note : null,
  }, existing.phone);

  const deleted = await store.delete(bookingId);
  if (deleted) console.info(`[booking] removed ${bookingId}`);
  return deleted;
}
