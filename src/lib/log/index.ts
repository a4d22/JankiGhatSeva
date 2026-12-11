import { shouldUseLocalStore } from "../db";
import { createDynamoLog } from "./dynamo-log";
import { localLog } from "./local-log";
import type { LogStore } from "./types";

export type { LogItem, LogStore, LogActor } from "./types";

let cached: LogStore | null = null;

/** Same storage choice as bookings: local file when USE_LOCAL_DB=true, DynamoDB otherwise. */
export function getLogStore(): LogStore {
  if (!cached) cached = shouldUseLocalStore() ? localLog : createDynamoLog();
  return cached;
}
