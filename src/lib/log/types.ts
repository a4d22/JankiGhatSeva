// Append-only activity log. Booking events and contact enquiries live in one table.
// The app can only WRITE and READ these items. There is deliberately no update or delete method,
// and the IAM policy grants no delete on the log table, so the history cannot be erased from the dashboard.
//
// Keys:
//   pk = booking ID (e.g. JGS-2026-ABCD)     for booking events
//   pk = ENQ#<enquiry id>                    for contact enquiries
//   sk = <ISO time>#<random suffix>          keeps events in order

export type LogActor = "system" | "coordinator" | "family";

export interface LogItem {
  pk: string;
  sk: string;
  type: string; // CREATED | SERVICE_REQUESTED | SERVICE_CONFIRMED | SERVICE_DECLINED | STATUS | PAYMENT | PAYMENT_ADJUSTED | ESTIMATE_REVISED | CANCEL_REQUESTED | CANCEL_DECLINED | CANCELLED | REMOVED | ENQUIRY | ENQUIRY_STATUS (ADVANCE = older name for PAYMENT)
  at: string; // ISO timestamp
  actor: LogActor;
  phoneHash?: string; // keyed hash of the phone, lets a family find their history after removal
  data: Record<string, string | number | boolean | null>;
}

export interface LogStore {
  readonly kind: "local" | "dynamodb";
  put(item: LogItem): Promise<void>;
  /** All items for one partition key, oldest first. */
  queryPk(pk: string): Promise<LogItem[]>;
  /** All items of one type across partitions (used for the enquiry inbox). */
  scanType(type: string): Promise<LogItem[]>;
}
