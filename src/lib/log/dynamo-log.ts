// DynamoDB activity log (table JankiGhatLog, or LOG_TABLE_NAME). Write, read and scan only.
import { PutCommand, QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { buildDocClient } from "../db/dynamo-store";
import type { LogItem, LogStore } from "./types";

export function createDynamoLog(): LogStore {
  const { doc } = buildDocClient();
  const table = process.env.LOG_TABLE_NAME || "JankiGhatLog";

  return {
    kind: "dynamodb",

    async put(item: LogItem) {
      // Condition stops an accidental overwrite of an existing event.
      await doc.send(
        new PutCommand({ TableName: table, Item: item, ConditionExpression: "attribute_not_exists(pk)" }),
      );
    },

    async queryPk(pk: string) {
      const items: LogItem[] = [];
      let startKey: Record<string, unknown> | undefined;
      do {
        const res = await doc.send(
          new QueryCommand({
            TableName: table,
            KeyConditionExpression: "pk = :pk",
            ExpressionAttributeValues: { ":pk": pk },
            ExclusiveStartKey: startKey,
          }),
        );
        items.push(...((res.Items ?? []) as LogItem[]));
        startKey = res.LastEvaluatedKey;
      } while (startKey);
      return items;
    },

    async scanType(type: string) {
      const items: LogItem[] = [];
      let startKey: Record<string, unknown> | undefined;
      do {
        const res = await doc.send(
          new ScanCommand({
            TableName: table,
            FilterExpression: "#t = :t",
            ExpressionAttributeNames: { "#t": "type" },
            ExpressionAttributeValues: { ":t": type },
            ExclusiveStartKey: startKey,
          }),
        );
        items.push(...((res.Items ?? []) as LogItem[]));
        startKey = res.LastEvaluatedKey;
      } while (startKey);
      return items;
    },
  };
}
