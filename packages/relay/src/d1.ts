import { ACCOUNT_TABLES, ASK_TABLE, type Database, DEVICE_TABLES, LOGIN_TABLE, PASSWORD_OFF_TABLE } from "./database";

type Value = string | number | null;
interface Statement {
  bind(...values: Value[]): Statement;
  all<Row>(): Promise<{ results: Row[]; meta: { changes: number } }>;
}
/** What is used here of a database that is asked over the network, as Cloudflare's D1 has it. */
export interface D1 {
  prepare(sql: string): Statement;
  /** All of them, or none. */
  batch(statements: Statement[]): Promise<unknown>;
}

export const databaseOn = (d1: D1): Database => ({
  all: async <Row>(sql: string, ...values: Value[]) =>
    (
      await d1
        .prepare(sql)
        .bind(...values)
        .all<Row>()
    ).results,
  run: async (sql, ...values) =>
    (
      await d1
        .prepare(sql)
        .bind(...values)
        .all()
    ).meta.changes,
});

/** What signs the sessions is kept with them: nobody has to think of one, and whoever reads them needs none. */
const SECRET_TABLE = "CREATE TABLE gateway_secret (one INTEGER PRIMARY KEY CHECK (one = 1), secret TEXT NOT NULL);";
const SCHEMA = ACCOUNT_TABLES + DEVICE_TABLES + LOGIN_TABLE + ASK_TABLE + PASSWORD_OFF_TABLE + SECRET_TABLE;
/** Idempotent DDL so a newer version can add tables to an existing database without a manual migration. */
const TABLES = SCHEMA.replace(/\bCREATE (TABLE|INDEX) (?!IF NOT EXISTS\b)/gi, "CREATE $1 IF NOT EXISTS ")
  .split(";")
  .map((sql) => sql.trim())
  .filter(Boolean);
const TABLE_NAMES = [...SCHEMA.matchAll(/\bCREATE TABLE (?:IF NOT EXISTS )?"?(\w+)"?/gi)].map((m) => m[1]!);

/** Makes the tables of a gateway with accounts of its own, adding any that are missing. Answers with its secret. */
export async function openTables(d1: D1): Promise<string> {
  const { all, run } = databaseOn(d1);
  const hasAll = async () => {
    const found = new Set(
      (await all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map(({ name }) => name),
    );
    return TABLE_NAMES.every((name) => found.has(name));
  };
  if (!(await hasAll()))
    try {
      await d1.batch(TABLES.map((sql) => d1.prepare(sql)));
    } catch (error) {
      // The first two requests may come at once.
      if (!(await hasAll())) throw error;
    }
  const [kept] = await all<{ secret: string }>("SELECT secret FROM gateway_secret");
  if (kept) return kept.secret;
  const made = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0"));
  await run("INSERT INTO gateway_secret (one, secret) VALUES (1, ?) ON CONFLICT DO NOTHING", made.join(""));
  const [after] = await all<{ secret: string }>("SELECT secret FROM gateway_secret");
  return after!.secret;
}
