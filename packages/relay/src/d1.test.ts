import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";

import { type D1, databaseOn, openTables } from "./d1";
import { lightPasswords } from "./light-passwords";

/** D1 as far as it is asked here, on a database in the memory. */
function d1(): D1 {
  const database = new Database(":memory:");
  const prepare = (sql: string, values: (string | number | null)[] = []): ReturnType<D1["prepare"]> => ({
    bind: (...next) => prepare(sql, next),
    all: async <Row>() => ({ results: database.query(sql).all(...values) as Row[], meta: { changes: 0 } }),
  });
  const batch: D1["batch"] = async (statements) => {
    database.run("BEGIN");
    try {
      // Nothing in here waits for anything, so no other batch comes in between.
      const all = statements.map(async (one) => await one.all());
      database.run("COMMIT");
      return await Promise.all(all);
    } catch (error) {
      database.run("ROLLBACK");
      throw error;
    }
  };
  return { prepare, batch };
}

test("requests that come at once to a new gateway make its tables once, and agree on its secret", async () => {
  const database = d1();
  const [first, second] = await Promise.all([openTables(database), openTables(database)]);
  expect(first).toMatch(/^[0-9a-f]{64}$/);
  expect(second).toBe(first);
  expect(await openTables(database)).toBe(first);
});

test("an existing database that misses a newer table gets it without losing its secret", async () => {
  const database = d1();
  const secret = await openTables(database);
  await databaseOn(database).run("DROP TABLE asked_login");
  expect(await openTables(database)).toBe(secret);
  const rows = await databaseOn(database).all(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'asked_login'",
  );
  expect(rows).toHaveLength(1);
});

test("lightPasswords hashes with a salt and verifies in constant time", async () => {
  const a = await lightPasswords.hash("derived-key-material");
  const b = await lightPasswords.hash("derived-key-material");
  expect(a).not.toBe(b);
  expect(await lightPasswords.verify({ hash: a, password: "derived-key-material" })).toBe(true);
  expect(await lightPasswords.verify({ hash: a, password: "wrong-key-material" })).toBe(false);
  expect(await lightPasswords.verify({ hash: "malformed", password: "derived-key-material" })).toBe(false);
});
