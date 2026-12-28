import { RELAY, RelayEnd, SHARED_SANDBOX, sharedSandboxResponse } from "@veynode/protocol";
import { databaseOn, Devices, Gateway, lightPasswords, openTables, OwnAccounts, relayHeaders } from "@veynode/relay";

import { type Hub, refuse } from "./hub";

export { Hub } from "./hub";

/** A gateway of one's own on Cloudflare, with accounts of its own: see `deploy/cloudflare`. */
export type Env = {
  DEVICES: D1Database;
  HUB: DurableObjectNamespace<Hub>;
  /** Whether anybody can make an account ("1"), or only the first one who comes. */
  OPEN_SIGNUP?: string;
};

/** By the address it was asked at, for as long as the Worker stays in the memory: making one takes a while. */
const gateways = new Map<string, Promise<Gateway>>();

export default {
  async fetch(request, env): Promise<Response> {
    const answer = await answerTo(request, env);
    // A socket has to be handed on as it is.
    if (answer.webSocket) return answer;
    const secure = new Response(answer.body, answer);
    secure.headers.set("strict-transport-security", "max-age=31536000");
    return secure;
  },
} satisfies ExportedHandler<Env>;

async function answerTo(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  // Not for the runtime on a computer, which has no https.
  if (url.protocol === "http:" && !/^(127\.0\.0\.1|localhost)$/.test(url.hostname)) {
    url.protocol = "https:";
    return Response.redirect(url.href, 301);
  }
  const { pathname } = url;
  if (pathname === SHARED_SANDBOX && request.method === "GET") return sharedSandboxResponse(url);
  if (pathname === RELAY && request.headers.get("upgrade") === "websocket") {
    const { webSocket } = await relay(request, env, url.origin);
    return new Response(null, { status: 101, webSocket, headers: relayHeaders(request) });
  }
  const ip = request.headers.get("cf-connecting-ip") ?? "127.0.0.1";
  try {
    return await (await gatewayOf(env, url.origin)).answer(request, pathname, ip);
  } catch (error) {
    console.error(error);
    return Response.json({ error: "The gateway has a problem. Try again later" }, { status: 500 });
  }
}

function gatewayOf(env: Env, origin: string): Promise<Gateway> {
  let gateway = gateways.get(origin);
  if (!gateway) {
    gateways.set(origin, (gateway = makeGateway(env, origin)));
    gateway.catch(() => gateways.delete(origin));
  }
  return gateway;
}

async function makeGateway(env: Env, origin: string): Promise<Gateway> {
  const db = databaseOn(env.DEVICES);
  const devices = new Devices(db);
  const relays = (account: string) => {
    const hub = env.HUB.getByName(account);
    return { online: async () => await hub.online(), changed: async () => await hub.changed(account) };
  };
  const accounts = new OwnAccounts({
    database: env.DEVICES,
    db,
    secret: await openTables(env.DEVICES),
    passwords: lightPasswords,
    origin,
    signUp: env.OPEN_SIGNUP === "1" ? "open" : "first",
    onReset: (email, link) => console.log(`A new password for ${email} is chosen here, within an hour: ${link}`),
    onDeleted: async (account) => {
      await devices.forget(account);
      await relays(account).changed();
    },
  });
  return new Gateway({ accounts, devices, relay: relays, url: origin });
}

/** A socket to the relay of the account, for a device that signed what it asks. */
async function relay(request: Request, env: Env, origin: string): Promise<Response> {
  try {
    const ask = await (await gatewayOf(env, origin)).admits(request);
    if (!ask) return refuse(RelayEnd.signedOut);
    const asked = new URLSearchParams(ask);
    return await env.HUB.getByName(ask.account).fetch(new Request(`https://hub/?${asked.toString()}`, request));
  } catch (error) {
    console.error(error);
    return refuse(RelayEnd.broken);
  }
}
