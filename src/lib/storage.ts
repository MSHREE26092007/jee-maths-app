import postgres from "postgres";
import type { DB } from "./db";
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
export const sql = url
  ? postgres(url, {
      max: 3,
      prepare: false,
      idle_timeout: 10,
      connect_timeout: 10,
    })
  : null;
export const unconfigured = Boolean(process.env.VERCEL && !sql);
let initialized: Promise<void>;
export async function init() {
  if (!initialized)
    initialized = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS apex_state (id int PRIMARY KEY, data jsonb NOT NULL)`;
      await sql`CREATE TABLE IF NOT EXISTS apex_files (id text PRIMARY KEY, content bytea NOT NULL)`;
      await sql`CREATE TABLE IF NOT EXISTS apex_live (room text PRIMARY KEY, data jsonb NOT NULL)`;
    })().catch((error) => {
      initialized = undefined;
      throw error;
    });
  await initialized;
}
export async function update<T>(
  initial: () => DB,
  fn: (db: DB) => T,
  file?: { id: string; bytes: Buffer },
): Promise<T> {
  await init();
  return (await sql.begin(async (tx) => {
    await tx`INSERT INTO apex_state VALUES (1,'{}') ON CONFLICT DO NOTHING`;
    const [row] = await tx`SELECT data FROM apex_state WHERE id=1 FOR UPDATE`;
    const db: DB = row.data.users ? row.data : initial();
    db.sessions = db.sessions.filter((x) => x.until > Date.now());
    const result = fn(db);
    if (file && db.posts.some((x) => x.file === file.id))
      await tx`INSERT INTO apex_files VALUES (${file.id},${file.bytes})`;
    await tx`UPDATE apex_state SET data=${tx.json(db)} WHERE id=1`;
    return result;
  })) as T;
}
