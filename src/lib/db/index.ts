import { createDynamoStore } from "./dynamo-store";
import { localStore } from "./local-store";
import type { BookingStore } from "./types";

export type { BookingStore, StorageKind } from "./types";
export { BookingIdConflictError } from "./types";

let cached: BookingStore | null = null;

/**
 * USE_LOCAL_DB=true  -> local JSON store (.local-bookings.json)
 * USE_LOCAL_DB=false -> DynamoDB
 * unset              -> local store only when no AWS credentials are configured and we are not
 *                       running on AWS (Amplify/Lambda sets AWS_EXECUTION_ENV); otherwise DynamoDB.
 */
export function shouldUseLocalStore(): boolean {
  const flag = process.env.USE_LOCAL_DB?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  const hasCredentials = Boolean(process.env.APP_AWS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID);
  const onAws = Boolean(process.env.AWS_EXECUTION_ENV);
  return !hasCredentials && !onAws;
}

export function getBookingStore(): BookingStore {
  if (!cached) cached = shouldUseLocalStore() ? localStore : createDynamoStore();
  return cached;
}
