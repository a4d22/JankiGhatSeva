"use client";

// Booking IDs remembered on this device only (browser storage). This is a convenience list, not a login:
// the family still enters their phone number to see a booking.
import { useSyncExternalStore } from "react";

const KEY = "jgs-my-bookings";
const EMPTY: string[] = [];
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string").slice(0, 20) : EMPTY;
  } catch {
    return EMPTY;
  }
}

// useSyncExternalStore needs a stable snapshot, so cache the parsed list until it changes.
let cache: string[] | null = null;
function snapshot(): string[] {
  if (cache === null) cache = read();
  return cache;
}

function subscribe(onChange: () => void) {
  const onStorage = () => {
    cache = null; // another tab changed the list
    onChange();
  };
  listeners.add(onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveBookingId(bookingId: string): void {
  const next = [bookingId, ...snapshot().filter((id) => id !== bookingId)].slice(0, 20);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage can be blocked; the family can still use the page normally.
  }
  cache = null;
  listeners.forEach((notify) => notify());
}

export function useSavedBookingIds(): string[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}
