// DynamoDB store (table JankiGhatBookings in ap-south-1 by default).
// Credentials: APP_AWS_* keys from .env.local (local dev / explicit keys),
// or the default provider chain on Amplify / Lambda (the attached service role).
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
  type QueryCommandOutput,
  type ScanCommandOutput,
} from "@aws-sdk/lib-dynamodb";
import { normalizeBooking, type Booking, type BookingPatch, type StoredBooking } from "../booking";
import { BookingIdConflictError, type BookingStore } from "./types";

const INDEX_NAME = "ArrivalDateIndex";

export function buildDocClient(): { doc: DynamoDBDocumentClient; table: string } {
  const region = process.env.AWS_REGION || "ap-south-1";
  const accessKeyId = process.env.APP_AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.APP_AWS_SECRET_ACCESS_KEY;
  const credentials = accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined;

  // Local machines must not silently fall back to the admin profile in ~/.aws.
  if (!credentials && !process.env.AWS_EXECUTION_ENV) {
    throw new Error(
      "DynamoDB credentials missing: set APP_AWS_ACCESS_KEY_ID and APP_AWS_SECRET_ACCESS_KEY in .env.local (run scripts/setup-aws.ps1), or set USE_LOCAL_DB=true.",
    );
  }

  const client = new DynamoDBClient({ region, credentials });
  return {
    doc: DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } }),
    table: process.env.DYNAMODB_TABLE_NAME || "JankiGhatBookings",
  };
}

export function createDynamoStore(): BookingStore {
  const { doc, table } = buildDocClient();

  return {
    kind: "dynamodb",

    async create(booking) {
      try {
        await doc.send(
          new PutCommand({
            TableName: table,
            Item: booking,
            ConditionExpression: "attribute_not_exists(bookingId)",
          }),
        );
      } catch (err) {
        if (err instanceof Error && err.name === "ConditionalCheckFailedException") {
          throw new BookingIdConflictError(booking.bookingId);
        }
        throw err;
      }
    },

    async get(bookingId) {
      const res = await doc.send(new GetCommand({ TableName: table, Key: { bookingId } }));
      return res.Item ? normalizeBooking(res.Item as StoredBooking) : null;
    },

    async listByDate(arrivalDate) {
      const items: Booking[] = [];
      let startKey: Record<string, unknown> | undefined;
      do {
        const res: QueryCommandOutput = await doc.send(
          new QueryCommand({
            TableName: table,
            IndexName: INDEX_NAME,
            KeyConditionExpression: "#d = :d",
            ExpressionAttributeNames: { "#d": "arrivalDate" },
            ExpressionAttributeValues: { ":d": arrivalDate },
            ExclusiveStartKey: startKey,
          }),
        );
        items.push(...((res.Items ?? []) as StoredBooking[]).map(normalizeBooking));
        startKey = res.LastEvaluatedKey;
      } while (startKey);
      return items;
    },

    async listAll() {
      const items: Booking[] = [];
      let startKey: Record<string, unknown> | undefined;
      do {
        const res: ScanCommandOutput = await doc.send(
          new ScanCommand({ TableName: table, ExclusiveStartKey: startKey }),
        );
        items.push(...((res.Items ?? []) as StoredBooking[]).map(normalizeBooking));
        startKey = res.LastEvaluatedKey;
      } while (startKey);
      return items;
    },

    async update(bookingId, patch: BookingPatch) {
      const names: Record<string, string> = {};
      const values: Record<string, unknown> = {};
      const sets: string[] = [];
      Object.entries(patch).forEach(([field, value], i) => {
        if (value === undefined) return;
        names[`#f${i}`] = field;
        values[`:v${i}`] = value;
        sets.push(`#f${i} = :v${i}`);
      });
      if (sets.length === 0) {
        const current = await doc.send(new GetCommand({ TableName: table, Key: { bookingId } }));
        return current.Item ? normalizeBooking(current.Item as StoredBooking) : null;
      }

      try {
        const res = await doc.send(
          new UpdateCommand({
            TableName: table,
            Key: { bookingId },
            UpdateExpression: `SET ${sets.join(", ")}`,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
            ConditionExpression: "attribute_exists(bookingId)",
            ReturnValues: "ALL_NEW",
          }),
        );
        return res.Attributes ? normalizeBooking(res.Attributes as StoredBooking) : null;
      } catch (err) {
        if (err instanceof Error && err.name === "ConditionalCheckFailedException") return null;
        throw err;
      }
    },

    async delete(bookingId) {
      try {
        await doc.send(
          new DeleteCommand({
            TableName: table,
            Key: { bookingId },
            ConditionExpression: "attribute_exists(bookingId)",
          }),
        );
        return true;
      } catch (err) {
        if (err instanceof Error && err.name === "ConditionalCheckFailedException") return false;
        throw err;
      }
    },
  };
}
