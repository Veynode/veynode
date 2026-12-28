import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { submit } from "./store-submission";

const folder = mkdtempSync(join(tmpdir(), "veynode-store-"));
const servers: Bun.Server<undefined>[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) await server.stop(true);
  rmSync(folder, { recursive: true, force: true });
});

const old = { fileName: "old.msix", fileStatus: "Uploaded", version: "1.0.0.0" };

/** A Store with version 1.0.0.0. */
async function store({ pending = "", storage = 201 } = {}) {
  const asked: string[] = [];
  const blocks = new Map<string, Uint8Array>();
  const got: { body?: Record<string, unknown>; file?: Uint8Array } = {};
  const statuses = ["CommitStarted", "PreProcessing"];
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const { pathname, searchParams } = new URL(request.url);
      if (pathname === "/file") {
        if (storage !== 201) return new Response("", { status: storage });
        if (searchParams.get("comp") === "block") blocks.set(searchParams.get("blockid")!, await request.bytes());
        else {
          const ids = [...(await request.text()).matchAll(/<Latest>(.+?)<\/Latest>/g)].map(([, id]) =>
            blocks.get(id!)!,
          );
          got.file = new Uint8Array(await new Blob(ids as BlobPart[]).arrayBuffer());
        }
        return new Response("", { status: 201 });
      }
      const path = pathname.replace("/v1.0/my/applications/app", "");
      asked.push(`${request.method} ${path}`);
      const next = { id: "2", status: "PendingCommit", targetPublishMode: "Manual", listings: { en: 1 } };
      if (path === "")
        return Response.json({
          lastPublishedApplicationSubmission: { id: "1" },
          ...(pending && { pendingApplicationSubmission: { id: "2" } }),
        });
      if (path === "/submissions/1") return Response.json({ id: "1", status: "Published", applicationPackages: [old] });
      if (path.endsWith("/status")) return Response.json({ status: statuses.shift() });
      if (request.method === "PUT") got.body = (await request.json()) as Record<string, unknown>;
      return Response.json({
        ...next,
        ...(pending && { status: pending }),
        fileUploadUrl: `${server.url}file?sig=a`,
        applicationPackages: [old],
      });
    },
  });
  servers.push(server);
  const archive = join(folder, "packages.zip");
  const bytes = new Uint8Array(9 * 1024 * 1024).map((_, index) => index / 40_000);
  await Bun.write(archive, bytes);
  const send = (version: string) =>
    submit({ app: "app", token: "t", version, packages: ["/x/new.msix"], archive }, server.url.origin, 0);
  return { send, asked, got, bytes };
}

test("a new version takes the place of the old packages and keeps all else", async () => {
  const { send, asked, got, bytes } = await store();
  expect(await send("1.1.0.0")).toBe(true);
  expect(got.body).toMatchObject({
    targetPublishMode: "Immediate",
    listings: { en: 1 },
    applicationPackages: [
      { fileName: "old.msix", fileStatus: "PendingDelete" },
      { fileName: "new.msix", fileStatus: "PendingUpload" },
    ],
  });
  expect(Bun.hash(got.file!)).toBe(Bun.hash(bytes));
  expect(asked.slice(-3)).toEqual([
    "POST /submissions/2/commit",
    "GET /submissions/2/status",
    "GET /submissions/2/status",
  ]);
});

test("a version that is there, or a submission of somebody else, is left alone", async () => {
  const there = await store();
  expect(await there.send("1.0.0.0")).toBe(false);
  const busy = await store({ pending: "PendingCommit" });
  await expect(busy.send("1.1.0.0")).rejects.toThrow("PendingCommit");
  expect([...there.asked, ...busy.asked].filter((one) => !one.startsWith("GET"))).toEqual([]);
});

test("one that broke off does not stand in the way of the next", async () => {
  const { send, asked } = await store({ storage: 403 });
  await expect(send("1.1.0.0")).rejects.toThrow("403");
  expect(asked.at(-1)).toBe("DELETE /submissions/2");
});
