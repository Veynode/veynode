import { expect, test } from "bun:test";

import { gatewaySocket, proxyFor } from "./gateway-socket";

test("the gateway is reached through the proxy named for its kind of address, unless it is left out", () => {
  const proxy = "http://127.0.0.1:7890";
  const to = (env: Parameters<typeof proxyFor>[1], url = "wss://veynode.com/relay") => proxyFor(url, env);
  expect(to({ HTTPS_PROXY: proxy })).toBe(proxy);
  expect(to({ https_proxy: "127.0.0.1:7890" })).toBe(proxy);
  expect(to({ HTTP_PROXY: proxy })).toBeUndefined();
  expect(to({ HTTP_PROXY: proxy }, "ws://box.lan:4300/relay")).toBe(proxy);
  expect(to({ HTTPS_PROXY: "socks5://127.0.0.1:7890" })).toBeUndefined();
  for (const NO_PROXY of ["*", "veynode.com", "localhost, .veynode.com", "veynode.com:443"])
    expect(to({ HTTPS_PROXY: proxy, NO_PROXY })).toBeUndefined();
  for (const NO_PROXY of ["example.com", "node.com", "veynode.com:8443"])
    expect(to({ HTTPS_PROXY: proxy, NO_PROXY })).toBe(proxy);
});

test("after a proxy that does not lead there, or cannot be read, the gateway is tried without", async () => {
  const gateway = Bun.serve({
    port: 0,
    fetch: (request, server) => (server.upgrade(request) ? undefined : new Response()),
    websocket: { message() {} },
  });
  const { HTTP_PROXY, http_proxy, NO_PROXY, no_proxy } = process.env;
  delete process.env.http_proxy;
  delete process.env.NO_PROXY;
  delete process.env.no_proxy;
  const opens = () => {
    // Not a loopback name: Bun itself leaves the proxy out for what NO_PROXY named when it started.
    const socket = gatewaySocket(`ws://0.0.0.0:${gateway.port}`);
    return new Promise<boolean>((resolve) => {
      socket.onopen = () => (socket.close(), resolve(true));
      socket.onclose = () => resolve(false);
    });
  };
  try {
    process.env.HTTP_PROXY = "http://127.0.0.1:1";
    expect([await opens(), await opens(), await opens()]).toEqual([false, true, false]);
    await opens();
    process.env.HTTP_PROXY = "http://a b:1";
    expect(await opens()).toBe(true);
  } finally {
    for (const [name, value] of Object.entries({ HTTP_PROXY, http_proxy, NO_PROXY, no_proxy }))
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    await gateway.stop(true);
  }
});
