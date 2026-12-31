import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type Carried, Carry, DragOut, generationIn, inputOf, pointingOf, takeFiles } from "./file-drag";

/** What the engine is told, and a program that says these words. */
async function trial<T>(words: string, run: (program: string, hand: Parameters<typeof takeFiles>[1]) => Promise<T>) {
  const home = mkdtempSync(join(tmpdir(), "veynode-drag-"));
  const program = join(home, "file-drag");
  writeFileSync(program, `#!/bin/sh\n${words}\n`, { mode: 0o755 });
  const told: { type: number; code: number }[] = [];
  const send = (message: Uint8Array) => void told.push({ type: message[20]!, code: message[23]! });
  try {
    return { answer: await run(program, { generation: () => 7, send }), told };
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}
const at = { x: 0.5, y: 0.25 };

const carry = (words: string, files: Carried, to: typeof at | undefined) =>
  trial(words, async (program, hand) => {
    const one = new Carry(program, hand, files, at);
    const landed = await one.letGo(to);
    one.end();
    return landed;
  });
const types = ({ told }: { told: { type: number }[] }) => told.map(({ type }) => type);

test("files are only pressed on once they are under the pointer, and always let go again", async () => {
  const drop = (words: string) => carry(`read files; ${words}`, { paths: ["/a"] }, at);
  const taken = await drop("echo ready; echo lifted; echo took");
  expect(taken.answer).toEqual({ took: true });
  expect(types(taken)).toEqual([3, 4, 3, 3, 3, 3, 3, 5]);
  const covered = await drop("echo refused");
  expect(covered.answer).toEqual({ took: false });
  expect(types(covered)).toEqual([3]);
  const failed = await drop("echo ready");
  expect(failed.answer).toEqual({ took: false });
  expect(types(failed)).toEqual([3, 4, 5]);
});

test("files that are given up are not let go over anything before the drag has ended", async () => {
  const { answer, told } = await carry("read files; echo ready; echo lifted; read word", { paths: ["/a"] }, undefined);
  expect(answer).toEqual({ took: false });
  expect(told.slice(2)).toEqual([
    { type: 1, code: 41 },
    { type: 2, code: 41 },
    { type: 5, code: 1 },
  ]);
});

test("files of another computer come to the folder that the app names, in whatever order it says so", async () => {
  const files = { names: [{ name: "a.txt" }, { name: "b", folder: true as const }] };
  const to = (name: string) => `echo 'to {"name":"${name}","path":"/there/in it/${name}"}'`;
  const said = `read files; echo ready; echo lifted; ${to("a.txt")}; echo took; ${to("b")}; read word`;
  expect((await carry(said, files, at)).answer).toEqual({ took: true, folder: "/there/in it" });
});

test("where apps name no folder of their own, files of another computer come to ours", async () => {
  const to = `echo 'to {"name":"a.txt","path":"/ours/a.txt"}'`;
  const words = `[ "$1 $2" = "give /ours" ] || exit; read files; echo ready; echo lifted; echo took; ${to}; read word`;
  const { answer } = await trial(words, async (program, hand) => {
    const one = new Carry(program, hand, { names: [{ name: "a.txt" }] }, at, "/ours");
    const landed = await one.letGo(at);
    one.end();
    return landed;
  });
  expect(answer).toEqual({ took: true, folder: "/ours" });
});

test("while the pointer rests the computer goes on hearing where it is", async () => {
  await trial("read files; echo ready; echo lifted; read word", async (program, { generation }) => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const places: number[] = [];
    const send = (message: Uint8Array) => {
      if (message[20] === 3 && places.push(message[28]!) === 4) resolve();
    };
    const one = new Carry(program, { generation, send }, { paths: ["/a"] }, at);
    await one.lifted;
    one.moved(inputOf(7, 3, 0, { x: 1, y: 1 }));
    await promise;
    one.end();
    expect(places).toEqual([0x80, 0xff, 0xff, 0xff]);
  });
});

test("a drag without files goes on, and one with files is given up before the button is let go", async () => {
  const take = (held: object) =>
    trial(`echo '${JSON.stringify(held)}'`, (program, hand) => takeFiles(program, hand, at));
  expect((await take({ paths: [], folders: [] })).told).toEqual([]);
  const { answer, told } = await take({ paths: ["/a"], folders: [] });
  expect(answer.paths).toEqual(["/a"]);
  expect(told).toEqual([
    { type: 1, code: 41 },
    { type: 2, code: 41 },
    { type: 5, code: 1 },
  ]);
});

test("where the program covers what is under the pointer, files are let go over it while it is still there", async () => {
  const words = `echo '{"paths":["/a"],"folders":[]}'; exec sleep 2`;
  const began = performance.now();
  const { answer, told } = await trial(words, (program, hand) => takeFiles(program, hand, at, true));
  expect(answer.paths).toEqual(["/a"]);
  expect(told.map(({ type }) => type)).toEqual([3, 5]);
  expect(performance.now() - began).toBeLessThan(1_900);
});

test("the mouse of a page is told from its keys, and a picture from other messages", () => {
  expect(pointingOf(inputOf(7, 3, 0, at))).toBe("moves");
  expect(pointingOf(inputOf(7, 5, 1, at))).toBe("presses");
  expect(pointingOf(inputOf(7, 1, 41))).toBeUndefined();
  const picture = inputOf(7, 3, 0, at);
  expect(generationIn(picture)).toBeUndefined();
  picture[5] = 1;
  expect(generationIn(picture)).toBe(7);
});

test("what somebody drags out of a page is only waited for while they hold it", async () => {
  const out = async (words: string, files: Carried) => {
    const { answer } = await trial(`read files; ${words}`, async (program) => {
      const one = new DragOut(program);
      const lifted = await one.lift(files);
      one.isBack(true);
      return { lifted, landed: lifted ? await one.landed() : undefined };
    });
    return answer;
  };
  expect(await out("echo refused", { paths: ["/a"] })).toEqual({ lifted: false, landed: undefined });
  expect(await out("echo lifted; read word; [ $word = back ] && echo refused", { paths: ["/a"] })).toEqual({
    lifted: true,
    landed: { took: false },
  });
  const to = `echo 'to {"name":"a.txt","path":"/there/a.txt"}'`;
  expect(await out(`echo lifted; read word; echo took; ${to}; read word`, { names: [{ name: "a.txt" }] })).toEqual({
    lifted: true,
    landed: { took: true, folder: "/there" },
  });
});

test("files that wait in a folder of ours are fetched to it, whatever their names", async () => {
  const words = `read files; echo lifted; echo took; echo 'to {"name":"a","path":"/x/a"}'; echo 'to {"name":"b","path":"/y/b"}'; read word`;
  const { answer } = await trial(words, async (program) => {
    const one = new DragOut(program, "/waits");
    await one.lift({ names: [{ name: "a" }, { name: "b" }] });
    const landed = await one.landed();
    one.settle(true);
    await one.exited;
    return landed;
  });
  expect(answer).toEqual({ took: true, folder: "/waits" });
});
