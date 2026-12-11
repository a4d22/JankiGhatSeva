"use client";

// Remembered on this device only (browser or app storage). This is a convenience, not a login:
// the family's own phone number is stored here so their history can load without retyping.
import { useSyncExternalStore } from "react";
import type { EnquiryCategory } from "@/lib/catalog";

export interface SavedBooking {
  bookingId: string;
  phone: string; // 10 digits, as used for the booking
}

export interface SavedEnquiry {
  enquiryId: string;
  category: EnquiryCategory;
  message: string;
  at: string; // ISO time
}

const BOOKINGS_KEY = "jgs-my-bookings";
const ENQUIRIES_KEY = "jgs-my-enquiries";
const MAX_ITEMS = 30;

const EMPTY_BOOKINGS: SavedBooking[] = [];
const EMPTY_ENQUIRIES: SavedEnquiry[] = [];

type Store<T> = {
  key: string;
  empty: T[];
  cache: T[] | null;
  listeners: Set<() => void>;
  parse: (value: unknown) => T[];
};

function readStore<T>(store: Store<T>): T[] {
  if (store.cache !== null) return store.cache;
  try {
    const raw = window.localStorage.getItem(store.key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    store.cache = Array.isArray(parsed) ? store.parse(parsed) : store.empty;
  } catch {
    store.cache = store.empty;
  }
  return store.cache;
}

function writeStore<T>(store: Store<T>, next: T[]) {
  try {
    window.localStorage.setItem(store.key, JSON.stringify(next));
  } catch {
    // Storage can be blocked. The page still works, the history just won't be remembered.
  }
  store.cache = next;
  store.listeners.forEach((notify) => notify());
}

function subscribeStore<T>(store: Store<T>, onChange: () => void) {
  const onStorage = () => {
    store.cache = null; // another tab changed the list
    onChange();
  };
  store.listeners.add(onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    store.listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

const isBooking = (v: unknown): v is SavedBooking =>
  typeof v === "object" && v !== null && typeof (v as SavedBooking).bookingId === "string" && typeof (v as SavedBooking).phone === "string";

const isEnquiry = (v: unknown): v is SavedEnquiry =>
  typeof v === "object" && v !== null && typeof (v as SavedEnquiry).enquiryId === "string" && typeof (v as SavedEnquiry).message === "string";

const bookingStore: Store<SavedBooking> = {
  key: BOOKINGS_KEY,
  empty: EMPTY_BOOKINGS,
  cache: null,
  listeners: new Set(),
  parse: (value) => (value as unknown[]).filter(isBooking).slice(0, MAX_ITEMS),
};

const enquiryStore: Store<SavedEnquiry> = {
  key: ENQUIRIES_KEY,
  empty: EMPTY_ENQUIRIES,
  cache: null,
  listeners: new Set(),
  parse: (value) => (value as unknown[]).filter(isEnquiry).slice(0, MAX_ITEMS),
};

/** Adds or refreshes a booking in this device's history (newest first). */
export function rememberBooking(bookingId: string, phone: string): void {
  const next = [{ bookingId, phone }, ...readStore(bookingStore).filter((b) => b.bookingId !== bookingId)].slice(0, MAX_ITEMS);
  writeStore(bookingStore, next);
}

/** Adds an enquiry to this device's history (newest first). */
export function rememberEnquiry(enquiry: SavedEnquiry): void {
  const next = [enquiry, ...readStore(enquiryStore).filter((e) => e.enquiryId !== enquiry.enquiryId)].slice(0, MAX_ITEMS);
  writeStore(enquiryStore, next);
}

export function useSavedBookings(): SavedBooking[] {
  return useSyncExternalStore(
    (cb) => subscribeStore(bookingStore, cb),
    () => readStore(bookingStore),
    () => EMPTY_BOOKINGS,
  );
}

export function useSavedEnquiries(): SavedEnquiry[] {
  return useSyncExternalStore(
    (cb) => subscribeStore(enquiryStore, cb),
    () => readStore(enquiryStore),
    () => EMPTY_ENQUIRIES,
  );
}
