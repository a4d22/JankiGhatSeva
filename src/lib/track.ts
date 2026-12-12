// Shared types for the family "Track my booking" page. Safe for client and server.
import type { AddOnId, PackageId, ReasonCode, ServiceKind, SupportOption, TransportMode } from "./catalog";
import type { ServiceRequest } from "./booking";

export type FamilyStatus = "RECEIVED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REMOVED";

export type TimelineKind =
  | "RECEIVED"
  | "CONFIRMED"
  | "COMPLETED"
  | "CANCELLED"
  | "REMOVED"
  | "PAYMENT"
  | "PAYMENT_ADJUSTED"
  | "ESTIMATE_REVISED"
  | "SERVICE_REQUESTED"
  | "SERVICE_CONFIRMED"
  | "SERVICE_DECLINED"
  | "CANCEL_REQUESTED"
  | "CANCEL_DECLINED";

export interface TimelineEntry {
  at: string;
  kind: TimelineKind;
  amount?: number; // payments, adjustments, and the new estimate
  reason?: ReasonCode;
  note?: string; // only for reasons, estimate revisions and adjustments; never internal notes
  service?: { kind: ServiceKind; option: SupportOption | TransportMode | null };
}

export interface TrackResult {
  bookingId: string;
  arrivalDate: string;
  arrivalSlot: string;
  packageId: PackageId;
  addOns: AddOnId[];
  estimatedTotal: number; // the original estimate
  currentEstimate: number; // the estimate now in use
  amountPaid: number;
  balance: number; // currentEstimate - amountPaid. Negative means a refund is due.
  services: ServiceRequest[];
  specialRequests: string;
  status: FamilyStatus;
  reason?: ReasonCode;
  note?: string; // only ever set when the reason is OTHER
  cancelRequestPending?: boolean; // a family cancellation request is waiting for the coordinator
  timeline: TimelineEntry[];
}
