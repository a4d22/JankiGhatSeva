import { randomInt } from "node:crypto";
import {
  computeEstimatedTotal,
  type BookingStatus,
  type OtherNeedsStatus,
  type ReasonCode,
  type RefundType,
  type ServiceKind,
} from "../catalog";
import {
  diffService,
  refundableLeft,
  settlement,
  type Booking,
  type BookingPatch,
  type Payment,
  type Refund,
  type ServiceRequest,
} from "../booking";
import { BookingIdConflictError, getBookingStore } from "../db";
import { istToday } from "../time";
import type { BookingDraft, ServiceInput } from "../validation";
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

/** Flat values for the log: a full snapshot of one service request. Null where a field does not apply. */
export function serviceLogData(service: ServiceRequest): Record<string, string | number | null> {
  return {
    kind: service.kind,
    transportMode: service.transportMode,
    headcount: service.headcount,
    days: service.days,
    pickupPoint: service.pickupPoint || null,
    dropPoint: service.dropPoint || null,
    preferredTime: service.preferredTime || null,
  };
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
  // Recomputed on the server: never trust a client-supplied total.
  const estimate = computeEstimatedTotal(draft.packageId, draft.addOns);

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
    estimatedTotal: estimate,
    currentEstimate: estimate,
    payments: [] as Payment[],
    refunds: [] as Refund[],
    services: draft.services.map((s) => ({ ...s, status: "REQUESTED" as const })),
    specialRequests: draft.specialRequests,
    otherNeedsStatus: "OPEN" as OtherNeedsStatus,
    coordinatorUpdate: "",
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
        specialRequests: booking.specialRequests || null,
        documentsConfirmed: draft.documentsConfirmed,
      }, phone);

      for (const service of booking.services) {
        await safeLog(booking.bookingId, "SERVICE_REQUESTED", "system", serviceLogData(service), phone);
      }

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
        services: booking.services,
        specialRequests: booking.specialRequests,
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
      await safeLog(bookingId, "STATUS", "coordinator", { status: input.status, statusFrom: before.status }, before.phone);
    }
  }

  return updated;
}

/**
 * Records money received (positive), a non-refundable booking fee, or a correction (negative, with a note).
 * Payments are appended, never edited. Returns null if the booking does not exist.
 */
export async function recordPayment(
  bookingId: string,
  amount: number,
  note: string,
  nonRefundable: boolean,
): Promise<Booking | null> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return null;

  const at = new Date().toISOString();
  const isFee = amount > 0 && nonRefundable;
  const payments: Payment[] = [...before.payments, { amount, at, note, nonRefundable: isFee }];
  const updated = await store.update(bookingId, { payments, updatedAt: at });
  if (!updated) return null;

  const type = amount < 0 ? "PAYMENT_ADJUSTED" : isFee ? "BOOKING_FEE" : "PAYMENT";
  await safeLog(
    bookingId,
    type,
    "coordinator",
    { amount, note: note || null, nonRefundable: isFee, balance: settlement(updated).balance },
    before.phone,
  );
  return updated;
}

export type RecordRefundResult =
  | { status: "ok"; booking: Booking; amount: number }
  | { status: "not_found" }
  | { status: "nothing_refundable" }
  | { status: "too_much"; refundable: number };

/**
 * Records a refund that has been paid to the family. FULL refunds everything refundable. PARTIAL refunds
 * the amount given. The non-refundable booking fee is never refunded. A reference is required.
 */
export async function recordRefund(
  bookingId: string,
  type: RefundType,
  requestedAmount: number | null,
  reference: string,
  note: string,
): Promise<RecordRefundResult> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return { status: "not_found" };

  const left = refundableLeft(before);
  const amount = type === "FULL" ? left : (requestedAmount ?? 0);
  if (amount <= 0) return { status: "nothing_refundable" };
  if (amount > left) return { status: "too_much", refundable: left };

  const at = new Date().toISOString();
  const refunds: Refund[] = [...before.refunds, { amount, at, type, reference, note }];
  const updated = await store.update(bookingId, { refunds, updatedAt: at });
  if (!updated) return { status: "not_found" };

  const after = settlement(updated);
  await safeLog(
    bookingId,
    "REFUND",
    "coordinator",
    {
      amount,
      refundType: type,
      reference,
      note: note || null,
      balance: after.balance,
      refundDue: after.refundDue,
    },
    before.phone,
  );
  return { status: "ok", booking: updated, amount };
}

export type ReviseEstimateResult = { status: "ok"; booking: Booking } | { status: "not_found" } | { status: "unchanged" };

/** Changes the estimate after discussion with the family. The original estimate is kept on the record and in the log. */
export async function reviseEstimate(bookingId: string, amount: number, note: string): Promise<ReviseEstimateResult> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return { status: "not_found" };
  if (amount === before.currentEstimate) return { status: "unchanged" };

  const updated = await store.update(bookingId, { currentEstimate: amount, updatedAt: new Date().toISOString() });
  if (!updated) return { status: "not_found" };

  await safeLog(
    bookingId,
    "ESTIMATE_REVISED",
    "coordinator",
    { from: before.currentEstimate, to: amount, note: note || null, balance: settlement(updated).balance },
    before.phone,
  );
  return { status: "ok", booking: updated };
}

export type ServiceChangeResult =
  | { status: "ok"; booking: Booking }
  | { status: "not_found" }
  | { status: "no_service" }
  | { status: "exists" }
  | { status: "unchanged" };

/** Confirms or declines one service request. */
export async function decideService(
  bookingId: string,
  kind: ServiceKind,
  decision: "CONFIRMED" | "DECLINED",
): Promise<ServiceChangeResult> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return { status: "not_found" };

  const current = before.services.find((s) => s.kind === kind);
  if (!current) return { status: "no_service" };
  if (current.status === decision) return { status: "unchanged" };

  const services = before.services.map((s) => (s.kind === kind ? { ...s, status: decision } : s));
  const updated = await store.update(bookingId, { services, updatedAt: new Date().toISOString() });
  if (!updated) return { status: "not_found" };

  await safeLog(
    bookingId,
    decision === "CONFIRMED" ? "SERVICE_CONFIRMED" : "SERVICE_DECLINED",
    "coordinator",
    { kind },
    before.phone,
  );
  return { status: "ok", booking: updated };
}

/** Changes the details of an existing service request (headcount, days, transport mode, places, time). Status is kept. */
export async function replaceService(bookingId: string, kind: ServiceKind, next: ServiceInput): Promise<ServiceChangeResult> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return { status: "not_found" };
  const current = before.services.find((s) => s.kind === kind);
  if (!current) return { status: "no_service" };

  const replaced: ServiceRequest = { ...next, status: current.status };
  if (JSON.stringify(replaced) === JSON.stringify(current)) return { status: "unchanged" };

  const services = before.services.map((s) => (s.kind === kind ? replaced : s));
  const updated = await store.update(bookingId, { services, updatedAt: new Date().toISOString() });
  if (!updated) return { status: "not_found" };

  // The log keeps what changed (old and new values), not only the final details.
  const changes = diffService(current, replaced);
  await safeLog(bookingId, "SERVICE_UPDATED", "coordinator", { ...serviceLogData(replaced), changes: JSON.stringify(changes) }, before.phone);
  return { status: "ok", booking: updated };
}

/** Adds a service the family did not ask for at booking time, or one agreed after a call. */
export async function addService(bookingId: string, next: ServiceInput): Promise<ServiceChangeResult> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return { status: "not_found" };
  if (before.services.some((s) => s.kind === next.kind)) return { status: "exists" };

  const added: ServiceRequest = { ...next, status: "REQUESTED" };
  const updated = await store.update(bookingId, {
    services: [...before.services, added],
    updatedAt: new Date().toISOString(),
  });
  if (!updated) return { status: "not_found" };

  await safeLog(bookingId, "SERVICE_ADDED", "coordinator", serviceLogData(added), before.phone);
  return { status: "ok", booking: updated };
}

/** Removes a service request, for example when the family no longer needs it. The removal stays in the log. */
export async function removeService(bookingId: string, kind: ServiceKind): Promise<ServiceChangeResult> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return { status: "not_found" };
  if (!before.services.some((s) => s.kind === kind)) return { status: "no_service" };

  const updated = await store.update(bookingId, {
    services: before.services.filter((s) => s.kind !== kind),
    updatedAt: new Date().toISOString(),
  });
  if (!updated) return { status: "not_found" };

  await safeLog(bookingId, "SERVICE_REMOVED", "coordinator", { kind }, before.phone);
  return { status: "ok", booking: updated };
}

export interface OtherNeedsInput {
  requestText?: string; // the family's request, if the coordinator corrects or adds to it
  status?: OtherNeedsStatus;
  coordinatorUpdate?: string; // shown to the family
}

/** Coordinator updates the family's other needs: the request text, its status, and what the family is told. */
export async function updateOtherNeeds(bookingId: string, input: OtherNeedsInput): Promise<ServiceChangeResult> {
  const store = getBookingStore();
  const before = await store.get(bookingId);
  if (!before) return { status: "not_found" };

  const patch: Partial<Pick<Booking, "specialRequests" | "otherNeedsStatus" | "coordinatorUpdate">> = {};
  if (input.requestText !== undefined && input.requestText !== before.specialRequests) {
    patch.specialRequests = input.requestText;
  }
  if (input.status !== undefined && input.status !== before.otherNeedsStatus) patch.otherNeedsStatus = input.status;
  if (input.coordinatorUpdate !== undefined && input.coordinatorUpdate !== before.coordinatorUpdate) {
    patch.coordinatorUpdate = input.coordinatorUpdate;
  }
  if (Object.keys(patch).length === 0) return { status: "unchanged" };

  const updated = await store.update(bookingId, { ...patch, updatedAt: new Date().toISOString() });
  if (!updated) return { status: "not_found" };

  await safeLog(
    bookingId,
    "OTHER_NEEDS_UPDATED",
    "coordinator",
    {
      status: updated.otherNeedsStatus,
      statusFrom: before.otherNeedsStatus,
      update: updated.coordinatorUpdate || null,
      requestText: patch.specialRequests ?? null,
    },
    before.phone,
  );
  return { status: "ok", booking: updated };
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

// ---------- Messages on a booking (family comments and coordinator replies) ----------

export const MAX_MESSAGE_LENGTH = 1000;

/**
 * A family member comments on their booking, for example to ask for a change while it is being processed
 * or after it is done. The comment is logged and the coordinator is alerted. Nothing is changed automatically.
 * Returns null when the booking ID and phone do not match.
 */
export async function addFamilyComment(bookingId: string, phone: string, text: string): Promise<Booking | null> {
  const booking = await getBookingStore().get(bookingId);
  if (!booking || booking.phone !== phone) return null;
  await logBookingEvent(bookingId, "FAMILY_COMMENT", "family", { text }, phone);
  return booking;
}

/** Coordinator replies to the family. Shown on the family's Track page as a message from Janki Niwas. */
export async function addCoordinatorReply(bookingId: string, text: string): Promise<boolean> {
  const booking = await getBookingStore().get(bookingId);
  if (!booking) return false;
  await logBookingEvent(bookingId, "COORDINATOR_REPLY", "coordinator", { text }, booking.phone);
  return true;
}
