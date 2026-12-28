import type { AskingDevice } from "@veynode/protocol";

/*
 * What the addresses say that `page-login.ts` makes. Apart from it, as every page of a gateway reads its address before
 * anything else, and the keys of a password are 13 kB that only a sign-in needs.
 */

/**
 * `controlled`: whether it asks to be only controlled. `secret`: shows it that the answer is from who has the link, and
 * not from the gateway. Undefined: that Veynode does not know of it yet. `app`: it waits in the app, not in a terminal.
 */
export type Asking = AskingDevice & { controlled?: boolean | undefined; secret?: string | undefined; app?: true };

/** What a phone has scanned: the key of the computer, and what the gateway does not see. */
export type Scan = Pick<Asking, "key" | "secret">;

const SECRET = /^[A-Z2-7]{32}$/;

/** Reads what follows the `#` of a page that lets a computer in. Undefined: it is not whole. */
export function readAsking(hash: string): Asking | undefined {
  const asked = new URLSearchParams(hash.replace(/^#/, ""));
  const key = asked.get("key") ?? "";
  const name = asked.get("name")?.trim().slice(0, 100);
  if (!/^[\w-]{43}$/.test(key)) return undefined;
  const controlled = { "0": false, "1": true }[asked.get("controlled") ?? ""];
  const secret = asked.get("secret") ?? undefined;
  // Cut short it would let nobody in, and leaving it out would let the gateway answer.
  if (secret !== undefined && !SECRET.test(secret)) return undefined;
  return {
    key,
    name: name || "Computer",
    ...(controlled !== undefined && { controlled }),
    ...(secret && { secret }),
    ...(asked.has("app") && { app: true }),
  };
}

/** What follows the `#` of a page that a phone has scanned. A computer that was not updated shows only its key. */
export function readScanned(hash: string): Scan | undefined {
  const [, key, secret] = /^#?([\w-]{43})(?:\.([A-Z2-7]{32}))?$/.exec(hash) ?? [];
  return key === undefined ? undefined : { key, ...(secret && { secret }) };
}
