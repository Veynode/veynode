import { createHandedKey, createLoginSecret, sealHanded, wordOfKey } from "@veynode/crypto";
import type { HandedLogin } from "@veynode/protocol";

import { Ask, Refused } from "./gateway-ask";
import type { Asking, Scan } from "./page-address";

const LOOK_MS = 2000;
/** Whoever makes an account on the way needs a while. */
export const PATIENCE_MS = 30 * 60_000;

export type PageLogin = {
  /**
   * Where the person signs in and lets the computer in. Whoever else sees it can ask them to, or hand over a code of an
   * account of their own: so both sides ask the person.
   */
  page: string;
  /** What they compare with the page. */
  word: string;
  /** Waits for the login code. */
  code: () => Promise<string>;
  /** Looks once whether it is there. */
  look: () => Promise<string | undefined>;
};

/** The way into an account for a computer where nobody types a password: a page of the gateway hands it a login code. */
export async function askOnPage(
  gateway: string,
  name: string,
  controlled = false,
  lookMs = LOOK_MS,
): Promise<PageLogin> {
  const secret = createLoginSecret();
  const { publicKey, take } = await waiting(new Ask(gateway, gateway, undefined, () => {}), secret);
  await take().catch((error: unknown) => {
    if (error instanceof Refused && error.status === 404)
      throw new Error("This gateway is too old for that. Use a login code: its page shows one", { cause: error });
    throw error;
  });
  return {
    // After the `#`, so that no server on the way hears of it, and the gateway least of all.
    page: `${gateway}/login#${new URLSearchParams({ key: publicKey, name, controlled: controlled ? "1" : "0", secret }).toString()}`,
    word: wordOfKey(publicKey),
    look: () => lookWith(take),
    code: async () => {
      const code = await until(take, PATIENCE_MS, lookMs);
      if (code === undefined) throw new Error("Nobody let this computer in. Run vn login again");
      return code;
    },
  };
}

/** The gateway knows the key, and could have made this one itself, of an account that it has the root key of. */
class Unproven extends Error {
  constructor() {
    super("The answer does not show that it is from you. Update your gateway, or use a login code: vn login vn_…");
  }
}

/** A key that a login code can be sealed for, and a look at whether one is there. `secret`: what it has to be sealed with. */
async function waiting(ask: Ask, secret: string | undefined) {
  const { publicKey, open } = await createHandedKey();
  const take = async () => {
    const { said } = await ask.post<HandedLogin>("/api/login/take", { to: publicKey });
    if (!said) return undefined;
    const code = await open(said.sealed, secret);
    if (code === undefined) throw new Unproven();
    return code;
  };
  return { publicKey, take };
}

/** The network may be away for a moment, while the person is on the page. */
const lookWith = async <T>(take: () => Promise<T | undefined>): Promise<T | undefined> =>
  await take().catch((error: unknown) => {
    if (error instanceof Unproven) throw error;
    return undefined;
  });

async function until<T>(look: () => Promise<T | undefined>, ms: number, lookMs: number): Promise<T | undefined> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, lookMs));
    const found = await lookWith(look);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** As long as what was scanned is good. */
export const SCAN_MS = 10 * 60_000;
/** What a computer shows to a phone. Whoever sees it can ask, and is not let in by it. The gateway sees nothing of it. */
export const scanPage = (gateway: string, { key, secret }: Required<Scan>): string =>
  `${gateway}/phone#${key}.${secret}`;

/** What the phone that scanned says of itself. Anybody can write it. */
export function readAsker(text: string | undefined): Asking | undefined {
  try {
    const { key, name } = JSON.parse(text ?? "") as Partial<Asking>;
    if (typeof key !== "string" || !/^[\w-]{43}$/.test(key)) return undefined;
    return { key, name: (typeof name === "string" && name.trim().slice(0, 100)) || "A phone" };
  } catch {
    return undefined;
  }
}

/** The way into an account for a phone that scanned this: it asks the computer that showed it, where the person says yes. */
export async function askByScan(
  { gateway, at = gateway }: { gateway: string; at?: string },
  { key: to, secret }: Scan,
  name: string,
  lookMs = LOOK_MS,
): Promise<Omit<PageLogin, "page" | "look">> {
  const ask = new Ask(gateway, at, undefined, () => {});
  const { publicKey, take } = await waiting(ask, secret);
  const asking = JSON.stringify({ key: publicKey, name });
  await ask.post("/api/login/ask", { to, sealed: await sealHanded(asking, to, secret) });
  return {
    word: wordOfKey(publicKey),
    code: async () => {
      const code = await until(take, SCAN_MS, lookMs);
      if (code === undefined) throw new Error("The computer did not let this phone in. Scan a new code there");
      return code;
    },
  };
}
