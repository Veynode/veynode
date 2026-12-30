/** What names a proxy for an address of this kind, and whom it is not to be asked for. */
type Env = Record<string, string | undefined>;

/**
 * The proxy the environment names for that address, as Bun goes by it for `fetch`, but not for a WebSocket by itself.
 * Only one that is spoken to in HTTP can be taken.
 */
export function proxyFor(address: string, env: Env = process.env): string | undefined {
  const { protocol, hostname, port } = new URL(address);
  const isSecure = protocol === "wss:";
  const named = isSecure ? env.https_proxy || env.HTTPS_PROXY : env.http_proxy || env.HTTP_PROXY;
  if (!named) return undefined;
  const at = port || (isSecure ? "443" : "80");
  const isDirect = (env.no_proxy || env.NO_PROXY || "").split(",").some((entry) => {
    const [, name = "", only] = /^(.*?)(?::(\d+))?$/.exec(entry.trim().toLowerCase())!;
    if (name === "*") return true;
    const domain = name.replace(/^\*?\./, "");
    return domain !== "" && (!only || only === at) && (hostname === domain || hostname.endsWith(`.${domain}`));
  });
  if (isDirect) return undefined;
  const proxy = named.includes("://") ? named : `http://${named}`;
  return /^https?:/i.test(proxy) ? proxy : undefined;
}

/** The last try through the proxy came to nothing: the next one goes past it, as all did before. */
let isDirectNext = false;

/**
 * A socket to the gateway, through the proxy if there is one for it. A proxy that is not running, or takes no WebSocket,
 * must not cut off a computer that reaches the gateway without: tries then take turns.
 */
export function gatewaySocket(url: string, protocols?: string[]): WebSocket {
  const proxy = isDirectNext ? undefined : proxyFor(url);
  isDirectNext = false;
  if (!proxy) return new WebSocket(url, protocols);
  let socket: WebSocket;
  try {
    socket = new WebSocket(url, { protocols, proxy } as unknown as string[]);
  } catch {
    // Not with the address, which may have a password in it.
    console.warn("The proxy named for the gateway has no address that can be read");
    return new WebSocket(url, protocols);
  }
  let isOpen = false;
  socket.addEventListener("open", () => (isOpen = true));
  socket.addEventListener("close", () => (isDirectNext ||= !isOpen));
  return socket;
}
