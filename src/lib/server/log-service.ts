import { createHmac, randomBytes, randomInt } from "node:crypto";
import { getLogStore } from "../log";
import type { LogActor, LogItem } from "../log/types";
import type { EnquiryCategory, EnquiryStatus, ReasonCode } from "../catalog";
import { isReasonCode } from "../catalog";

export type { LogItem };

/** Keyed hash of a phone number. Lets a family find their history without us keeping the number in the log. */
export function hashPhone(phone: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required to hash phone numbers");
  return createHmac("sha256", secret).update(`phone:${phone}`).digest("hex");
}

function newSk(at: string): string {
  return `${at}#${randomBytes(6).toString("hex")}`;
}

/** Appends one booking event. Changing the store's contents later is not possible through this module. */
export async function logBookingEvent(
  bookingId: string,
  type: string,
  actor: LogActor,
  data: LogItem["data"],
  phone: string,
): Promise<void> {
  const at = new Date().toISOString();
  await getLogStore().put({
    pk: bookingId,
    sk: newSk(at),
    type,
    at,
    actor,
    phoneHash: hashPhone(phone),
    data,
  });
}

export async function bookingEvents(bookingId: string): Promise<LogItem[]> {
  return getLogStore().queryPk(bookingId);
}

// ---------- Contact enquiries ----------

const ID_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function newEnquiryId(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ID_ALPHABET[randomInt(ID_ALPHABET.length)];
  return `Q-${s}`;
}

export interface EnquiryInput {
  category: EnquiryCategory;
  name: string;
  phone: string;
  message: string;
}

export async function createEnquiry(input: EnquiryInput): Promise<string> {
  const id = newEnquiryId();
  const at = new Date().toISOString();
  await getLogStore().put({
    pk: `ENQ#${id}`,
    sk: newSk(at),
    type: "ENQUIRY",
    at,
    actor: "system",
    data: { category: input.category, name: input.name, phone: input.phone, message: input.message },
  });
  return id;
}

export async function setEnquiryStatus(id: string, status: EnquiryStatus): Promise<boolean> {
  const store = getLogStore();
  const existing = await store.queryPk(`ENQ#${id}`);
  if (existing.length === 0) return false;
  const at = new Date().toISOString();
  await store.put({ pk: `ENQ#${id}`, sk: newSk(at), type: "ENQUIRY_STATUS", at, actor: "coordinator", data: { status } });
  return true;
}

export interface EnquiryRecord {
  id: string;
  at: string;
  status: EnquiryStatus;
  category: EnquiryCategory;
  name: string;
  phone: string;
  message: string;
}

export async function listEnquiries(): Promise<EnquiryRecord[]> {
  const store = getLogStore();
  const created = await store.scanType("ENQUIRY");
  const records: EnquiryRecord[] = [];
  for (const item of created) {
    const events = await store.queryPk(item.pk);
    const latest = events.filter((e) => e.type === "ENQUIRY_STATUS").pop();
    records.push({
      id: item.pk.replace("ENQ#", ""),
      at: item.at,
      status: ((latest?.data.status as EnquiryStatus | undefined) ?? "NEW"),
      category: item.data.category as EnquiryCategory,
      name: String(item.data.name ?? ""),
      phone: String(item.data.phone ?? ""),
      message: String(item.data.message ?? ""),
    });
  }
  return records.sort((a, b) => b.at.localeCompare(a.at));
}

// ---------- Helpers used by the family view ----------

export function reasonFromData(data: LogItem["data"]): { reason?: ReasonCode; note?: string } {
  const reason = isReasonCode(data.reason) ? data.reason : undefined;
  // A note is only ever shown to families when the reason is OTHER.
  const note = reason === "OTHER" && typeof data.note === "string" && data.note ? data.note : undefined;
  return { reason, note };
}
