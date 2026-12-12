// Shared types for the family "Track my booking" page. Safe for client and server.
import type { AddOnId, OtherNeedsStatus, PackageId, ReasonCode, RefundType, ServiceKind } from "./catalog";
import type { ServiceChange, ServiceRequest } from "./booking";

export type FamilyStatus = "RECEIVED" | "DISCUSSING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "REMOVED";

export type TimelineKind =
  | "RECEIVED"
  | "DISCUSSING"
  | "CONFIRMED"
  | "COMPLETED"
  | "CANCELLED"
  | "REMOVED"
  | "PAYMENT"
  | "BOOKING_FEE"
  | "PAYMENT_ADJUSTED"
  | "REFUND"
  | "ESTIMATE_REVISED"
  | "SERVICE_REQUESTED"
  | "SERVICE_ADDED"
  | "SERVICE_UPDATED"
  | "SERVICE_REMOVED"
  | "SERVICE_CONFIRMED"
  | "SERVICE_DECLINED"
  | "OTHER_NEEDS_UPDATED"
  | "FAMILY_COMMENT"
  | "COORDINATOR_REPLY"
  | "CANCEL_REQUESTED"
  | "CANCEL_DECLINED";

export interface TimelineEntry {
  at: string;
  kind: TimelineKind;
  amount?: number; // payments, refunds, adjustments, and the new estimate
  reason?: ReasonCode;
  note?: string; // reasons, estimate revisions, adjustments, and updates to the family; never internal notes
  reference?: string; // refunds: transaction number or UPI ID
  service?: ServiceKind;
  changes?: ServiceChange[]; // service edits: what the coordinator changed
}

export interface RefundView {
  at: string;
  amount: number;
  type: RefundType;
  reference: string;
}

export interface TrackResult {
  bookingId: string;
  arrivalDate: string;
  arrivalSlot: string;
  packageId: PackageId;
  addOns: AddOnId[];
  estimatedTotal: number; // the original estimate
  currentEstimate: number; // the estimate now in use
  amountPaid: number; // everything received, before refunds
  refunded: number; // paid back to the family
  retained: number; // non-refundable booking fee kept
  balance: number; // still to pay against the current estimate
  refundDue: number; // owed back to the family and not yet refunded
  refunds: RefundView[];
  services: ServiceRequest[];
  specialRequests: string;
  otherNeedsStatus: OtherNeedsStatus;
  coordinatorUpdate: string;
  status: FamilyStatus;
  reason?: ReasonCode;
  note?: string; // only ever set when the reason is OTHER
  cancelRequestPending?: boolean; // a family cancellation request is waiting for the coordinator
  timeline: TimelineEntry[];
}
