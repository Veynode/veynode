import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import { Bench } from "../bench";
import { SignIns } from "./sign-ins";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

const bytes = new TextEncoder().encode("Open https://github.com/login/device and enter code: 1A2B-3C4D\r\n");
/** Where they end. */
const END = 1000;

function setup() {
  const bench = new Bench([], () => {});
  const shell = { rests: false };
  const signIns = new SignIns(bench, () => Promise.resolve(shell.rests));
  const wait = async (ms: number) => {
    jest.advanceTimersByTime(ms);
    for (let turn = 0; turn < 5; turn++) await Promise.resolve();
  };
  /** Until it was looked at, and asked twice whether the command runs. */
  const settle = async () => {
    await wait(300);
    await wait(300);
  };
  return { bench, shell, signIns, wait, settle };
}

test("a command that waits for a sign-in is told until it is over", async () => {
  const { bench, shell, signIns, wait, settle } = setup();
  signIns.hear("one", { position: END, cols: 80, bytes });
  await settle();
  expect(bench.state.signIns).toEqual([{ terminal: "one", url: "https://github.com/login/device", code: "1A2B-3C4D" }]);
  await wait(1500);
  expect(bench.state.signIns).toHaveLength(1);
  shell.rests = true;
  await wait(1500);
  expect(bench.state.signIns).toBeUndefined();
  // Another device shows the terminal, and hears from the start what is over.
  shell.rests = false;
  signIns.hear("one", { position: END, cols: 80, bytes });
  await settle();
  expect(bench.state.signIns).toBeUndefined();
});

test("pieces are put together, and what a second page is told again is left out", async () => {
  const { bench, signIns, settle } = setup();
  const half = 30;
  for (let page = 0; page < 2; page++) {
    signIns.hear("one", { position: END - bytes.length + half, cols: 80, bytes: bytes.subarray(0, half) });
    signIns.hear("one", { position: END, cols: 80, bytes: bytes.subarray(half) });
  }
  // This one has a part that is known.
  const more = new TextEncoder().encode("4D\r\nWaiting\r\n");
  signIns.hear("one", { position: END + 9, cols: 80, bytes: more });
  await settle();
  expect(bench.state.signIns?.[0]).toMatchObject({ url: "https://github.com/login/device", code: "1A2B-3C4D" });
});

test("what was printed before the prompt is no sign-in, and a terminal that is gone waits for none", async () => {
  const { bench, shell, signIns, settle } = setup();
  shell.rests = true;
  signIns.hear("one", { position: END, cols: 80, bytes });
  await settle();
  expect(bench.state.signIns).toBeUndefined();
  // Nor does the next command ask for it.
  shell.rests = false;
  signIns.hear("one", { position: END + 10, cols: 80, bytes: new TextEncoder().encode("Building\r\n") });
  await settle();
  expect(bench.state.signIns).toBeUndefined();
  signIns.hear("two", { position: END, cols: 80, bytes });
  await settle();
  expect(bench.state.signIns).toHaveLength(1);
  signIns.forget("two");
  expect(bench.state.signIns).toBeUndefined();
});
