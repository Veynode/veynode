import { certify, createIdentity, createRoot, type Identity, sign, signRemovals } from "@veynode/crypto";
import {
  type Certificate,
  type DeviceKind,
  type Directory,
  RELAY_PING,
  RELAY_PONG,
  RELAY_PROTOCOL,
  RelayEnd,
  type RelayAsk,
  relayWords,
} from "@veynode/protocol";
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

type User = { id: string; token: string; password: string; root: Awaited<ReturnType<typeof createRoot>> };

/** The Worker as it is deployed, in the runtime of Cloudflare, with a local D1 database. */
const folder = mkdtempSync(join(tmpdir(), "veynode-hub-"));
const config = join(folder, "wrangler.jsonc");
writeFileSync(
  config,
  JSON.stringify({
    name: "veynode-gateway-test",
    main: join(import.meta.dir, "index.ts"),
    compatibility_date: "2026-12-01",
    compatibility_flags: ["nodejs_compat", "no_web_socket_compression"],
    vars: { OPEN_SIGNUP: "1" },
    d1_databases: [{ binding: "DEVICES", database_name: "veynode-gateway-test" }],
    durable_objects: { bindings: [{ name: "HUB", class_name: "Hub" }] },
    exports: { Hub: { type: "durable-object", storage: "sqlite" } },
  }),
);
const wrangler = (...args: string[]) =>
  Bun.spawn(["bunx", "wrangler", ...args, "-c", config, "--persist-to", folder], {
    cwd: join(import.meta.dir, ".."),
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" },
    stdout: "pipe",
    stderr: "pipe",
  });
let worker: ReturnType<typeof wrangler> | undefined;
let gateway: string;

beforeAll(async () => {
  const free = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const { port } = free;
  await free.stop(true);
  gateway = `http://127.0.0.1:${port}`;
  // By itself it looks for a free port for its inspector and takes it later: two that start at once take the same.
  const running = wrangler("dev", "--port", String(port), "--inspector-port", "0");
  worker = running;
  await new Promise<void>((resolve, reject) => {
    void running.exited.then(async () => reject(new Error(`The Worker ended: ${await running.stderr.text()}`)));
    void (async () => {
      let said = "";
      const letters = new TextDecoder();
      for await (const part of running.stdout) {
        said += letters.decode(part, { stream: true });
        if (said.includes("Ready on")) resolve();
      }
    })();
  });
  // Alone 3 seconds, and 30 while two sessions run every check at once. If it fails to start, that is known at once.
}, 90_000);

afterAll(async () => {
  worker?.kill();
  await worker?.exited;
  rmSync(folder, { recursive: true, force: true });
});

const post = async (path: string, body: object, token?: string, ip?: string) =>
  await fetch(gateway + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token && { authorization: `Bearer ${token}` }),
      ...(ip && { "cf-connecting-ip": ip }),
    },
    body: JSON.stringify(body),
  });

let nextIp = 1;
async function signUp(name: string): Promise<User> {
  const password = "p".repeat(43);
  const ip = `198.51.100.${nextIp++}`;
  const made = await post("/api/auth/sign-up/email", { name, email: `${name}@example.test`, password }, undefined, ip);
  expect(made.status).toBe(200);
  expect(made.headers.get("strict-transport-security")).toBe("max-age=31536000");
  const token = made.headers.get("set-auth-token")!;
  const { user } = (await made.json()) as { user: { id: string } };
  const root = await createRoot();
  const anchored = await post(
    "/api/keys/bootstrap",
    { rootPublicKey: root.publicKey, wrappedRoot: "w".repeat(32) },
    token,
    ip,
  );
  expect(anchored.status).toBe(200);
  return { id: user.id, token, password, root };
}

type Device = Identity & { user: User; certificate: Certificate };
async function device(user: User, kind: DeviceKind): Promise<Device> {
  const identity = await createIdentity();
  const certificate = await certify(user.root.privateKey, { account: user.id, id: identity.publicKey, kind });
  return { ...identity, user, certificate };
}
/** Says that it is there, and hears of the others: whether each is online. */
async function hello({ user, certificate }: Device): Promise<Record<string, boolean>> {
  const answer = await post("/api/devices", { certificate, name: "its-sealed-name-" }, user.token);
  expect(answer.status).toBe(200);
  return onlineIn((await answer.json()) as Directory);
}
const onlineIn = ({ devices }: Directory) =>
  Object.fromEntries(devices.map(({ certificate, online }) => [certificate.claims.id, online]));

/** A socket, and a wait for what it hears next: a message, or the code it was closed with. */
async function open({ user, publicKey, privateKey }: Device, what: Partial<RelayAsk> = {}, isOld = false) {
  const whole = { account: user.id, from: publicKey, ...what };
  const at = Date.now();
  const proof = await sign(privateKey, new Uint8Array(new TextEncoder().encode(relayWords(whole, at))));
  const asked = new URLSearchParams({ ...whole, at: String(at), proof }).toString();
  const socket = isOld
    ? new WebSocket(`${gateway}/api/relay?${asked}`)
    : new WebSocket(`${gateway}/api/relay`, [RELAY_PROTOCOL, Buffer.from(asked).toString("base64url")]);
  socket.binaryType = "arraybuffer";
  const heard: (string | ArrayBuffer | number)[] = [];
  let told = () => {};
  const hear = (one: string | ArrayBuffer | number) => {
    heard.push(one);
    told();
  };
  socket.onmessage = ({ data }) => hear(data);
  socket.onclose = ({ code }) => hear(code);
  const next = async () => {
    while (heard.length === 0) await new Promise<void>((resolve) => (told = resolve));
    return heard.shift()!;
  };
  /** On a line: the next news of this kind. */
  const news = async (kind: "call" | "directory") => {
    for (;;) {
      const one = JSON.parse((await next()) as string);
      if (kind in one) return one[kind];
    }
  };
  /** With which code it is closed. */
  const end = async () => {
    for (;;) {
      const one = await next();
      if (typeof one === "number") return one;
    }
  };
  return { socket, next, news, end };
}

test("a login code is handed to the computer that asks for it", async () => {
  const ann = await signUp("login");
  const { publicKey: to } = await createIdentity();
  const sealed = "its-sealed-login-code";
  expect(await (await post("/api/login/take", { to })).json()).toBeNull();
  expect((await post("/api/login/hand", { to, sealed }, ann.token)).status).toBe(200);
  expect(await (await post("/api/login/take", { to })).json()).toEqual({ sealed });

  expect(await (await post("/api/login/asked", { to })).json()).toBeNull();
  expect((await post("/api/login/ask", { to, sealed })).status).toBe(200);
  expect(await (await post("/api/login/asked", { to })).json()).toEqual({ sealed });
});

test("a device reaches a computer of its account, and nobody else does", async () => {
  const [ann, bob] = [await signUp("ann"), await signUp("bob")];
  const [mac, phone] = [await device(ann, "computer"), await device(ann, "browser")];
  const stranger = await device(bob, "computer");
  await hello(mac);
  await hello(stranger);
  const to = mac.publicKey;

  // It is off.
  expect(await hello(phone)).toEqual({ [mac.publicKey]: false, [phone.publicKey]: false });
  expect(await (await open(phone, { to })).end()).toBe(RelayEnd.off);

  // As a program up to 0.2.0-beta.27 does.
  const line = await open(mac, {}, true);
  expect(onlineIn(await line.news("directory"))).toEqual({ [mac.publicKey]: true, [phone.publicKey]: false });
  line.socket.send(RELAY_PING);
  expect(await line.next()).toBe(RELAY_PONG);
  expect(await hello(phone)).toMatchObject({ [mac.publicKey]: true });

  // Of another account, also if it says that it is of this one, or with a key that is not its own.
  expect(await (await open(stranger, { to })).end()).toBe(RelayEnd.off);
  expect(await (await open(stranger, { to, account: ann.id })).end()).toBe(RelayEnd.signedOut);
  expect(await (await open(stranger, { to, account: ann.id, from: phone.publicKey })).end()).toBe(RelayEnd.signedOut);

  const calling = open(phone, { to });
  const call = await line.news("call");
  // Only the computer that was called may answer.
  expect(await (await open(phone, { answer: call })).end()).toBe(RelayEnd.over);
  const there = await open(mac, { answer: call });
  const here = await calling;
  here.socket.addEventListener("open", () => {
    here.socket.send("hello");
    here.socket.send(new Uint8Array(1_100_000).fill(7));
    here.socket.send("last");
  });
  expect(await there.next()).toBe("hello");
  expect(new Uint8Array((await there.next()) as ArrayBuffer)).toEqual(new Uint8Array(1_100_000).fill(7));
  expect(await there.next()).toBe("last");
  there.socket.send("back");
  expect(await here.next()).toBe("back");

  // Another line of the same computer takes the place of the first.
  const newer = await open(mac);
  await newer.news("directory");
  expect(await line.end()).toBe(RelayEnd.replaced);

  // Removed from the account: its call ends, and the computer hears who is left.
  const claims = { account: ann.id, serial: 1, ids: [phone.publicKey] };
  const removals = await signRemovals(ann.root.privateKey, claims);
  expect((await post("/api/devices/end", removals, ann.token)).status).toBe(200);
  expect(await here.end()).toBe(RelayEnd.signedOut);
  expect(await there.end()).toBe(RelayEnd.over);
  expect(await newer.news("directory")).toMatchObject({ devices: [{ certificate: mac.certificate }], removals });
  expect(await (await open(phone, { to })).end()).toBe(RelayEnd.signedOut);

  // A computer goes, and the others hear it.
  const mini = await device(ann, "computer");
  await hello(mini);
  const other = await open(mini);
  expect(onlineIn(await other.news("directory"))).toMatchObject({ [mac.publicKey]: true });
  newer.socket.close();
  expect(onlineIn(await other.news("directory"))).toMatchObject({ [mac.publicKey]: false });
});

test("deleting an account forgets its devices and ends its relay lines at once", async () => {
  const eve = await signUp("eve");
  const mac = await device(eve, "computer");
  await hello(mac);
  const line = await open(mac);
  await line.news("directory");
  expect((await post("/api/auth/delete-user", { password: eve.password }, eve.token)).status).toBe(200);
  expect(await line.end()).toBe(RelayEnd.signedOut);
  // Its list is gone: what only a computer of the list may ask is refused.
  expect(await (await open(mac)).end()).toBe(RelayEnd.signedOut);
});
