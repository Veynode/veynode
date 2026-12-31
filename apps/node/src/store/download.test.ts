import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { bytesAt, fileAt, fileFrom } from "./download";

test("a mirror hears the name and the password of its address, which fetch leaves out", async () => {
  const wanted = `Basic ${btoa("me@example.com:a:secret")}`;
  const mirror = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: ({ headers }) =>
      headers.get("authorization") === wanted ? new Response("here") : new Response(null, { status: 401 }),
  });
  try {
    const url = new URL(`http://me%40example.com:a%3Asecret@127.0.0.1:${mirror.port}/`);
    expect(new TextDecoder().decode(await bytesAt(url))).toBe("here");
    url.password = "";
    await expect(bytesAt(url)).rejects.toThrow("the answer was 401");
  } finally {
    await mirror.stop(true);
  }
});

test("what only trickles, or is not the right file, comes from the next place", async () => {
  const right = new Uint8Array(1000).fill(7);
  const asked: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: ({ url }) => {
      const { pathname } = new URL(url);
      asked.push(pathname);
      if (pathname === "/wrong") return new Response(new Uint8Array(1000));
      if (pathname === "/right") return new Response(right);
      return new Response(new ReadableStream({ start: (stream) => stream.enqueue(right.slice(0, 10)) }));
    },
  });
  const folder = mkdtempSync(join(tmpdir(), "veynode-download-"));
  try {
    const file = join(folder, "file");
    const sha256 = new Bun.CryptoHasher("sha256").update(right).digest("hex");
    const urls = ["/trickle", "/wrong", "/right"].map((path) => new URL(path, server.url));
    await fileFrom(urls, file, { sha256, bytes: 1000 }, undefined, { ms: 50, bytes: 500 });
    expect(asked).toEqual(["/trickle", "/wrong", "/right"]);
    expect(await Bun.file(file).bytes()).toEqual(right);
    await expect(fileFrom([urls[1]!], file, { sha256, bytes: 1000 })).rejects.toThrow("not what was published");
  } finally {
    await server.stop(true);
    rmSync(folder, { recursive: true });
  }
});

/** Sends so many bytes of a part, though it says there is more, and breaks off when it is told to. */
function breaking(all: Uint8Array, each: number, givesRest: boolean) {
  const asked: (string | null)[] = [];
  let open: Bun.Socket<undefined> | undefined;
  const server = Bun.listen<undefined>({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      data(socket, data) {
        const range = /^range: bytes=(\d+)-/im.exec(data.toString())?.[1];
        asked.push(range ?? null);
        const from = givesRest ? Number(range ?? 0) : 0;
        const status = from > 0 ? `206 Partial Content\r\nContent-Range: bytes ${from}-999/1000` : "200 OK";
        // One that begins anew gives all of it the second time.
        const most = !givesRest && asked.length > 1 ? all.length : each;
        socket.write(`HTTP/1.1 ${status}\r\nContent-Length: ${all.length - from}\r\nConnection: close\r\n\r\n`);
        socket.write(all.subarray(from, from + most));
        open = socket;
      },
    },
  });
  const url = new URL(`http://127.0.0.1:${server.port}/`);
  return { asked, url, cut: () => void open?.end(), stop: () => server.stop(true) };
}

test.each([
  ["goes on where it broke off", true, [null, "400", "800"]],
  ["begins anew where a server gives no rest", false, [null, "400"]],
])("a download %s", async (_, givesRest, wanted) => {
  const all = Uint8Array.from({ length: 1000 }, (_, at) => at % 251);
  const server = breaking(all, 400, givesRest);
  const folder = mkdtempSync(join(tmpdir(), "veynode-download-"));
  try {
    const file = join(folder, "file");
    // What has come is in the file when the line breaks.
    const hash = await fileAt(server.url, file, "sha256", server.cut, undefined, undefined, [0, 0]);
    expect(hash).toEqual(new Bun.CryptoHasher("sha256").update(all).digest());
    expect(await Bun.file(file).bytes()).toEqual(all);
    expect(server.asked).toEqual(wanted);
  } finally {
    server.stop();
    rmSync(folder, { recursive: true });
  }
});

test("what is packed on the way is whole, though the length it came with is that of the pack", async () => {
  const body = Bun.gzipSync(new TextEncoder().encode("here"));
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response(body, { headers: { "content-encoding": "gzip" } }),
  });
  try {
    expect(new TextDecoder().decode(await bytesAt(server.url))).toBe("here");
  } finally {
    await server.stop(true);
  }
});

test("what is read whole has nothing twice when a server without rests begins anew", async () => {
  // Large, so that much of it has been read by the time the line breaks.
  const all = new Uint8Array(4_000_000).map((_, at) => at % 251);
  let asked = 0;
  const server = Bun.listen<{ rest: Uint8Array; isCut: boolean }>({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      data(socket) {
        const isCut = ++asked === 1;
        socket.data = { rest: isCut ? all.subarray(0, 3_000_000) : all, isCut };
        socket.write(`HTTP/1.1 200 OK\r\nContent-Length: ${all.length}\r\nConnection: close\r\n\r\n`);
        send(socket);
      },
      drain: send,
    },
  });
  function send(socket: Bun.Socket<{ rest: Uint8Array; isCut: boolean }>) {
    if (!socket.data) return;
    socket.data.rest = socket.data.rest.subarray(socket.write(socket.data.rest));
    if (socket.data.rest.length === 0 && socket.data.isCut) socket.end();
  }
  try {
    const read = await bytesAt(new URL(`http://127.0.0.1:${server.port}/`));
    expect(Buffer.from(read).equals(all)).toBe(true);
    expect(asked).toBe(2);
  } finally {
    server.stop(true);
  }
});
