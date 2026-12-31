import { afterEach, expect, jest, spyOn, test } from "bun:test";
import { createECDH, randomBytes } from "node:crypto";

import type { PushBrowser, PushStore } from "../store/push-store";
import { isPushService, Outbox, pushed, sealPush } from "./push";

const keys = () => {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  return pair;
};

/** One browser, and a push service that answers what `answers` says next: a text is a network that is out. */
function outbox(...answers: (number | string)[]) {
  const [theirs, ours] = [keys(), keys()];
  const browser: PushBrowser = {
    done: true,
    push: {
      endpoint: "https://web.push.apple.com/a",
      p256dh: theirs.getPublicKey().toString("base64url"),
      auth: randomBytes(16).toString("base64url"),
      publicKey: ours.getPublicKey().toString("base64url"),
      privateKey: ours.getPrivateKey().toString("base64url"),
    },
  };
  const asked: string[] = [];
  let heard = () => {};
  spyOn(globalThis, "fetch").mockImplementation((async (_url: string, { headers }: RequestInit) => {
    asked.push((headers as Record<string, string>).ttl!);
    heard();
    const answer = answers.shift() ?? 201;
    if (typeof answer === "string") throw new Error(answer);
    return new Response(null, { status: answer });
  }) as typeof fetch);
  spyOn(console, "warn").mockImplementation(() => {});
  const store = { all: () => [browser], keep: () => {} } as unknown as PushStore;
  return {
    box: new Outbox(store),
    browser,
    asked,
    next: () => new Promise<void>((resolve) => (heard = resolve)),
  };
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test("what the network did not let out is sent when the line is back, and then no more", async () => {
  const { box, browser, asked } = outbox("out");
  await box.send(browser, "a", "chat");
  await box.again();
  await box.again();
  expect(asked.length).toBe(2);
  box.stop();
});

test("it is tried again by itself, and with the time that is left to it", async () => {
  jest.useFakeTimers();
  const { box, browser, asked, next } = outbox("out");
  await box.send(browser, "a", "chat");
  const tried = next();
  jest.advanceTimersByTime(30_000);
  await tried;
  expect(asked).toEqual(["14400", "14370"]);
  box.stop();
});

test("it is not sent when it is no longer so, too old, or overtaken by a newer one", async () => {
  jest.useFakeTimers();
  const { box, browser, asked } = outbox("out", "out", "out", "out");
  let isSo = true;
  await box.send(browser, "a", "answered", () => isSo);
  isSo = false;
  await box.again();
  await box.send(browser, "a", "old");
  jest.setSystemTime(Date.now() + 4 * 3600_000);
  await box.again();
  expect(asked.length).toBe(2);
  await box.send(browser, "a", "chat");
  await box.send(browser, "b", "chat");
  await box.again();
  expect(asked.length).toBe(5);
  box.stop();
});

test("what the service refused is not sent again, and what it cannot take now once", async () => {
  const { box, browser, asked } = outbox(400, 503, 503);
  await box.send(browser, "a", "refused");
  await box.again();
  expect(asked.length).toBe(1);
  await box.send(browser, "a", "busy");
  await box.again();
  await box.again();
  expect(asked.length).toBe(3);
  box.stop();
});

test("a notice is sealed as in the example of RFC 8291", () => {
  const sealed = sealPush(
    Buffer.from("When I grow up, I want to be a watermelon"),
    {
      p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      auth: "BTBZMqHH6r4Tts7J_aSIgg",
    },
    { privateKey: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", salt: "DGv6ra1nlYgDCS1FRnbzlw" },
  );
  expect(sealed.toString("base64url")).toBe(
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
  );
});

test("only the push services of browsers are asked", () => {
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/a",
    "https://web.push.apple.com/a",
    "https://updates.push.services.mozilla.com/wpush/v2/a",
  ])
    expect(isPushService(endpoint)).toBe(true);
  for (const endpoint of [
    "http://fcm.googleapis.com/a",
    "https://192.168.1.1/a",
    "https://fcm.googleapis.com:8443/a",
    "https://a@fcm.googleapis.com/a",
    "https://web.push.apple.com.evil.test/a",
    "not an address",
  ])
    expect(isPushService(endpoint)).toBe(false);
});

test("a browser that opens addresses by itself is told the one of the chat, the task or what is to be done", () => {
  const notice = { sessionId: "a", title: "Fix it", body: "Done" };
  const app = "https://veynode.test/next/";
  const leadsTo = (more: object) => JSON.parse(pushed({ ...notice, ...more }, app)).notification.navigate;
  expect(JSON.parse(pushed(notice, app))).toMatchObject({ web_push: 8030, notification: { tag: "a" } });
  // With it, WebKit may end the app that is open.
  expect(JSON.parse(pushed(notice, app))).not.toHaveProperty("mutable");
  expect(leadsTo({})).toBe(`${app}s/a`);
  expect(leadsTo({ take: "t&1" })).toBe(`${app}s/a?take=t%261`);
  expect(leadsTo({ sessionId: "", task: "daily" })).toBe(`${app}scheduled/daily`);
  expect(leadsTo({ task: "daily", take: "t" })).toBe(`${app}s/a?take=t`);
  expect(JSON.parse(pushed(notice, undefined))).toEqual(notice);
});
