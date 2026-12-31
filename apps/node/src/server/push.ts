import type { Notice, PushAddress } from "@veynode/protocol";
import { createCipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";

import type { PushBrowser, PushStore } from "../store/push-store";

/**
 * The push services of the browsers there are. This computer asks no other address: who says one is a page, and could
 * have it ask something in the network here.
 */
const SERVICES =
  /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

export function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port, username, password } = new URL(endpoint);
  return protocol === "https:" && port === "" && !username && !password && SERVICES.test(hostname);
}

/** The one record that a push service takes. */
const RECORD = 4096;
/** What fits in it, beside the head, the tag and the mark at its end. */
export const MOST_PUSHED = RECORD - 86 - 16 - 1;
/** A phone that was off this long is told nothing old. */
const KEPT_S = 4 * 3600;
/** Apple takes a signature for at most a day. */
const SIGNED_S = 12 * 3600;
const TIMEOUT_MS = 15_000;
/** So long after a push service could not be reached it is asked again. The last one is for all further times. */
const AGAIN_MS = [30_000, 2 * 60_000, 10 * 60_000, 30 * 60_000];

const bytes = (text: string) => Buffer.from(text, "base64url");
const info = (text: string) => Buffer.from(`${text}\0`);

/**
 * What a browser is sent. With `app` it is a declarative push message (Push API, 3.3): the browser shows it even when the
 * service worker does not start, and a press opens the address. Never `mutable`, which wakes the worker first: when that
 * gives no answer, WebKit ends the whole app on the iPhone (a RELEASE_ASSERT in `WebsiteDataStore::processPushMessage`).
 */
export function pushed(notice: Notice, app: string | undefined): string {
  if (app === undefined) return JSON.stringify(notice);
  const { sessionId, title, body, take, task } = notice;
  // The same places as those of `open` in the service worker.
  const path =
    task !== undefined && take === undefined
      ? `scheduled/${encodeURIComponent(task)}`
      : `s/${encodeURIComponent(sessionId)}${take === undefined ? "" : `?take=${encodeURIComponent(take)}`}`;
  const notification = {
    title: title || "Veynode",
    body,
    navigate: new URL(path, app).href,
    tag: task ?? sessionId,
    renotify: true,
    data: { sessionId, take, task },
  };
  return JSON.stringify({ web_push: 8030, notification });
}

/** Encrypts it for that browser alone, as Web Push has it (RFC 8291). `fixed`: for a test. */
export function sealPush(
  text: Uint8Array,
  { p256dh, auth }: Pick<PushAddress, "p256dh" | "auth">,
  fixed?: { privateKey: string; salt: string },
): Buffer<ArrayBuffer> {
  const ours = createECDH("prime256v1");
  if (fixed) ours.setPrivateKey(bytes(fixed.privateKey));
  else ours.generateKeys();
  const salt = fixed ? bytes(fixed.salt) : randomBytes(16);
  const [from, to] = [ours.getPublicKey(), bytes(p256dh)];
  const derive = (key: Buffer, salt: Buffer, about: Buffer, length: number) =>
    Buffer.from(hkdfSync("sha256", key, salt, about, length));
  const secret = derive(ours.computeSecret(to), bytes(auth), Buffer.concat([info("WebPush: info"), to, from]), 32);
  const key = derive(secret, salt, info("Content-Encoding: aes128gcm"), 16);
  const cipher = createCipheriv("aes-128-gcm", key, derive(secret, salt, info("Content-Encoding: nonce"), 12));
  const head = Buffer.alloc(5);
  head.writeUInt32BE(RECORD);
  head[4] = from.length;
  // The 2 says that no record follows.
  return Buffer.concat([
    salt,
    head,
    from,
    cipher.update(text),
    cipher.update(Buffer.of(2)),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}

/** Says to the push service that it comes from who the browser gave its address to (RFC 8292). */
async function signed({ endpoint, publicKey, privateKey }: PushAddress): Promise<string> {
  const point = bytes(publicKey);
  const [x, y] = [point.subarray(1, 33), point.subarray(33)].map((half) => half.toString("base64url"));
  const algorithm = { name: "ECDSA", namedCurve: "P-256" };
  const jwk = { kty: "EC", crv: "P-256", x: x!, y: y!, d: privateKey };
  const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["sign"]);
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = {
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + SIGNED_S,
    // Whom the service can write to. Apple refuses one without it.
    sub: "https://veynode.com",
  };
  const said = `${part({ typ: "JWT", alg: "ES256" })}.${part(claims)}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(said));
  return `vapid t=${said}.${Buffer.from(signature).toString("base64url")}, k=${publicKey}`;
}

/**
 * Hands a text to the browser's push service, and gives its status: 404 and 410 say that the browser is not there any
 * more. A text says that the service was not reached. `topic`: what waits there for a phone that is off is replaced by a
 * newer one of the same.
 */
async function push(address: PushAddress, text: string, topic: string, keptS: number): Promise<number | string> {
  const request: RequestInit = {
    method: "POST",
    headers: {
      authorization: await signed(address),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: String(keptS),
      // Else a phone that lies there gets it when it wakes up by itself.
      urgency: "high",
      topic: new Bun.CryptoHasher("sha256").update(topic).digest("base64url").slice(0, 32),
    },
    body: sealPush(Buffer.from(text), address),
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };
  return fetch(address.endpoint, request).then(
    ({ status }) => status,
    (error: unknown) => String(error),
  );
}

/** What a push service has yet to take. */
type Unsent = {
  endpoint: string;
  text: string;
  topic: string;
  /** Whether it is still to be told. */
  isSo: () => boolean;
  until: number;
  /** It is not under way: it is tried again. */
  waits?: boolean;
  hasFailed?: boolean;
  /** The service answered that it cannot take it now. */
  wasPutOff?: boolean;
};

/**
 * Tells the browsers of `pushes`, which forgets those that are not there any more. While the network here is out it keeps
 * what it could not send, only in memory, and tries again after ever longer, or when `again` is called.
 */
export class Outbox {
  /** The newest for each browser and topic: an older one is not sent any more. */
  readonly #unsent = new Map<string, Unsent>();
  #next: Timer | undefined;
  #step = 0;

  constructor(private readonly pushes: PushStore) {}

  send({ push }: PushBrowser, text: string, topic: string, isSo = () => true): Promise<void> {
    const { endpoint } = push;
    const one: Unsent = { endpoint, text, topic, isSo, until: Date.now() + KEPT_S * 1000 };
    const key = `${endpoint} ${topic}`;
    this.#unsent.set(key, one);
    return this.#try(key, one);
  }

  /** Sends all that waits, at once: the line is back. */
  async again(): Promise<void> {
    this.#step = 0;
    await this.#flush();
  }

  stop(): void {
    this.#clear();
    this.#unsent.clear();
  }

  async #flush(): Promise<void> {
    this.#clear();
    const waiting = [...this.#unsent].filter(([, one]) => one.waits);
    await Promise.all(waiting.map(([key, one]) => this.#try(key, one)));
  }

  #clear(): void {
    clearTimeout(this.#next);
    this.#next = undefined;
  }

  async #try(key: string, one: Unsent): Promise<void> {
    one.waits = false;
    const browser = this.pushes.all().find(({ push }) => push.endpoint === one.endpoint);
    const left = Math.ceil((one.until - Date.now()) / 1000);
    if (!browser || left <= 0 || !one.isSo()) return this.#drop(key, one);
    const host = new URL(one.endpoint).hostname;
    let status: number | string;
    try {
      status = await push(browser.push, one.text, one.topic, left);
    } catch (error) {
      console.warn(`A notice for ${host} cannot be made: ${String(error)}`);
      return this.#drop(key, one);
    }
    if (status === 404 || status === 410) this.pushes.keep(({ push }) => push.endpoint !== one.endpoint);
    else if (typeof status !== "number" || status >= 300) {
      if (!one.hasFailed) console.warn(`${host} did not take a notice: ${status}`);
      // What it refused is not asked again, and what it cannot take now only once.
      const isKept = typeof status === "string" || ((status === 429 || status >= 500) && !one.wasPutOff);
      if (typeof status === "number") one.wasPutOff = true;
      if (isKept) return this.#keep(key, one);
    }
    this.#drop(key, one);
  }

  #drop(key: string, one: Unsent): void {
    if (this.#unsent.get(key) === one) this.#unsent.delete(key);
    if (this.#unsent.size === 0) this.#clear();
  }

  #keep(key: string, one: Unsent): void {
    // A newer one has taken its place, or it was stopped.
    if (this.#unsent.get(key) !== one) return;
    one.waits = true;
    // Not as long as those that have waited for long.
    if (!one.hasFailed) {
      this.#step = 0;
      this.#clear();
    }
    one.hasFailed = true;
    this.#next ??= setTimeout(
      () => {
        this.#step++;
        void this.#flush();
      },
      AGAIN_MS[Math.min(this.#step, AGAIN_MS.length - 1)],
    ).unref();
  }
}
