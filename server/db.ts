import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

const nodeRequire = createRequire(path.join(process.cwd(), "server", "db.ts"));
const Database = nodeRequire("better-sqlite3") as typeof import("better-sqlite3");

const dataDir = path.resolve(process.cwd(), "data");
const databasePath =
  process.env.GROCERIES_DB_PATH ?? path.join(dataDir, "groceries.sqlite");

mkdirSync(path.dirname(databasePath), { recursive: true });

export const db = new Database(databasePath);

db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS stores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    position INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    purchased INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_items_store_position
    ON items (store_id, position);
`);
