import { expect, test } from "bun:test";

import { arrives, isAt, linked, watchFor } from "./hand-over";

test("a page is there once it stays there, and not while a sign-in only names where it leads", async () => {
  expect(isAt("https://shop.example/login?next=/orders", "/orders")).toBe(false);
  const urls = [
    "https://shop.example/login?next=/orders",
    undefined,
    "https://shop.example/orders",
    "https://id.example/",
    ...Array<string>(2).fill("https://shop.example/orders?page=1"),
  ];
  let looks = 0;
  const sees = arrives(() => Promise.resolve(urls[looks++]), "shop.example/orders");
  expect(await watchFor(sees, () => true, 0)).toBe(true);
  expect(looks).toBe(urls.length);
});

test("nobody looks any more once the person has answered, and an error is not the end", async () => {
  let looks = 0;
  const fails = () => (looks++, Promise.reject(new Error("The browser has ended")));
  expect(await watchFor(fails, () => looks < 3, 0)).toBeUndefined();
  expect(looks).toBe(3);
  // They said it themselves while it was looked at.
  let isOpen = true;
  expect(
    await watchFor(
      () => ((isOpen = false), Promise.resolve(true)),
      () => isOpen,
      0,
    ),
  ).toBeUndefined();
});

test("a no to the connection ends the wait as a yes does", async () => {
  const says = (...links: ("off" | "asks" | "refused" | "on")[]) => linked(() => Promise.resolve(links.shift()!));
  expect(await watchFor(says("off", "asks", "on"), () => true, 0)).toBe(true);
  expect(await watchFor(says("asks", "refused"), () => true, 0)).toBe(false);
});
