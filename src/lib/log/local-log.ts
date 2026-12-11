// Local developer log: .local-log.json in the project root (USE_LOCAL_DB=true only).
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { LogItem, LogStore } from "./types";

const FILE = path.join(process.cwd(), ".local-log.json");

function readAll(): LogItem[] {
  if (!existsSync(FILE)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(FILE, "utf8"));
    return Array.isArray(parsed) ? (parsed as LogItem[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: LogItem[]): void {
  const tmp = `${FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(items, null, 2), "utf8");
  renameSync(tmp, FILE);
}

export const localLog: LogStore = {
  kind: "local",

  async put(item) {
    const all = readAll();
    if (all.some((i) => i.pk === item.pk && i.sk === item.sk)) throw new Error("log item already exists");
    all.push(item);
    writeAll(all);
  },

  async queryPk(pk) {
    return readAll()
      .filter((i) => i.pk === pk)
      .sort((a, b) => a.sk.localeCompare(b.sk));
  },

  async scanType(type) {
    return readAll().filter((i) => i.type === type);
  },
};
