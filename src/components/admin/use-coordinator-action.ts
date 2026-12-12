"use client";

import { useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { ApiError } from "@/lib/client-api";
import type { Booking } from "@/lib/booking";

/**
 * Runs one coordinator action (payment, refund, service change, reply...). Shows the error message if it fails,
 * and passes the updated booking up when the server returns one.
 */
export function useCoordinatorAction(onUpdated: (booking: Booking) => void, onError: (message: string | null) => void) {
  const { tError } = useLanguage();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, after?: () => void): Promise<boolean> {
    setBusy(true);
    onError(null);
    try {
      const res = await action();
      if (res && typeof res === "object" && "booking" in res) onUpdated((res as { booking: Booking }).booking);
      after?.();
      return true;
    } catch (err) {
      onError(tError(err instanceof ApiError ? err.code : "generic"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, run };
}
