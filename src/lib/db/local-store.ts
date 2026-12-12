// Local developer store: bookings are kept in .local-bookings.json in the project root.
// Intended for `npm run dev` only. Data is NOT shared between machines or serverless instances.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { normalizeBooking, type Booking, type BookingPatch, type StoredBooking } from "../booking";
import { BookingIdConflictError, type BookingStore } from "./types";

const FILE = path.join(process.cwd(), ".local-bookings.json");

function readAll(): Booking[] {
  if (!existsSync(FILE)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(FILE, "utf8"));
    return Array.isArray(parsed) ? (parsed as StoredBooking[]).map(normalizeBooking) : [];
  } catch {
    return [];
  }
}

function writeAll(bookings: Booking[]): void {
  // Write to a temp file then rename, so a crash mid-write cannot corrupt the store.
  const tmp = `${FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(bookings, null, 2), "utf8");
  renameSync(tmp, FILE);
}

export const localStore: BookingStore = {
  kind: "local",

  async create(booking) {
    const all = readAll();
    if (all.some((b) => b.bookingId === booking.bookingId)) throw new BookingIdConflictError(booking.bookingId);
    all.push(booking);
    writeAll(all);
  },

  async get(bookingId) {
    return readAll().find((b) => b.bookingId === bookingId) ?? null;
  },

  async listByDate(arrivalDate) {
    return readAll().filter((b) => b.arrivalDate === arrivalDate);
  },

  async listAll() {
    return readAll();
  },

  async update(bookingId, patch: BookingPatch) {
    const all = readAll();
    const index = all.findIndex((b) => b.bookingId === bookingId);
    if (index === -1) return null;
    const updated: Booking = { ...all[index], ...stripUndefined(patch) };
    all[index] = updated;
    writeAll(all);
    return updated;
  },

  async delete(bookingId) {
    const all = readAll();
    const remaining = all.filter((b) => b.bookingId !== bookingId);
    if (remaining.length === all.length) return false;
    writeAll(remaining);
    return true;
  },
};

function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}
