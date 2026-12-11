// Shared types for the family "Track my booking" page. Safe for client and server.
import type { AddOnId, PackageId, ReasonCode } from "./catalog";

export type FamilyStatus = "RECEIVED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REMOVED";

export interface TimelineEntry {
  at: string;
  kind: "RECEIVED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REMOVED" | "ADVANCE" | "CANCEL_REQUESTED" | "CANCEL_DECLINED";
  amount?: number;
  reason?: ReasonCode;
  note?: string; // only ever set when the reason is OTHER
}

export interface TrackResult {
  bookingId: string;
  arrivalDate: string;
  arrivalSlot: string;
  packageId: PackageId;
  addOns: AddOnId[];
  estimatedTotal: number;
  status: FamilyStatus;
  advancePaid: number;
  reason?: ReasonCode;
  note?: string;
  cancelRequestPending?: boolean; // a family cancellation request is waiting for the coordinator
  timeline: TimelineEntry[];
}
