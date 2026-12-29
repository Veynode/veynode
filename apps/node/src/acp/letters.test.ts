import { readLetter, type Session } from "@veynode/protocol";
import { expect, test } from "bun:test";

import { type Correspondent, Letters } from "./letters";

function setup(...ids: string[]) {
  const heard: string[] = [];
  const stopped: string[] = [];
  const joined = new Set<string>();
  const chats = new Map(
    ids.map((id): [string, Correspondent] => {
      let [linked, askers]: string[][] = [[], []];
      return [
        id,
        {
          session: { id, agent: "codex", title: id.toUpperCase() } as Session,
          get linked() {
            return linked!;
          },
          get askers() {
            return askers!;
          },
          get isJoined() {
            return joined.has(id);
          },
          stop: () => void stopped.push(id),
          link: (other) => void (linked = [...linked!, other]),
          receive: (text, asker) => {
            const letter = readLetter(text)!;
            heard.push(`${letter.from} to ${id}, ${letter.kind}: ${letter.text}`);
            if (asker) askers = [...askers!, asker];
          },
          release: (asker) => void (askers = asker ? askers!.filter((one) => one !== asker) : []),
        },
      ];
    }),
  );
  const letters = new Letters(
    (id) => chats.get(id),
    () => [...chats.values()],
    () => "Codex",
  );
  return { letters, chats, heard, stopped, joined };
}

test("who asked hears once that it is done, and the answer is not asked for in return", () => {
  const { letters, chats, heard } = setup("a", "b");
  const b = chats.get("b")!;
  letters.send("a", "b", "look", true);
  letters.send("b", "a", "which?", true);
  expect(chats.get("a")!.askers).toEqual([]);
  letters.report(b, "waiting", "a question", false);
  letters.report(b, "done", "all well", true);
  letters.report(b, "done", "again", true);
  expect(heard).toEqual([
    "Codex · A to b, message: look",
    "Codex · B to a, message: which?",
    "Codex · B to a, waiting: a question",
    "Codex · B to a, done: all well",
  ]);
});

test("one that goes on at another computer is not begun here once more", () => {
  const { letters, chats, heard } = setup("a", "b");
  Object.assign(chats.get("b")!, { goneTo: "on Mini as “B”" });
  expect(() => letters.send("a", "b", "look", true)).toThrow("on Mini");
  expect(heard).toEqual([]);
});

test("one that the person stopped is not woken, and one that is gone keeps nobody from hearing it", () => {
  const { letters, chats, heard } = setup("a", "b", "c", "d");
  for (const id of ["a", "b", "c"]) letters.send(id, "d", "look", true);
  heard.length = 0;
  letters.forget("a");
  chats.delete("b");
  letters.report(chats.get("d")!, "done", "well", true);
  expect(heard).toEqual(["Codex · D to c, done: well"]);
});

test("two that go on without the person are to be asked for, until the person writes in one of them", () => {
  const { letters } = setup("a", "b", "c");
  for (let i = 0; i < 5; i++) {
    expect(letters.areAlone("a", "b")).toBe(false);
    letters.send("a", "b", "ping", false);
    letters.send("b", "a", "pong", false);
  }
  expect(letters.areAlone("b", "a")).toBe(true);
  letters.personWrote("c");
  expect(letters.areAlone("a", "b")).toBe(true);
  letters.personWrote("b");
  expect(letters.areAlone("a", "b")).toBe(false);
});

test("a stop also stops what a chat began and is at work, but nothing the person has written in", () => {
  const { letters, chats, stopped, joined } = setup("a", "own", "theirs", "other", "quiet");
  for (const id of ["own", "theirs", "quiet"])
    Object.assign(chats.get(id)!.session, { startedBy: "a", status: id === "quiet" ? "idle" : "running" });
  for (const id of ["own", "theirs", "other"]) letters.send("a", id, "look", true);
  joined.add("theirs");
  expect(letters.workingFor("a")).toBe(3);
  letters.stop("a");
  expect(stopped).toEqual(["own"]);
  expect([...chats.values()].flatMap(({ askers }) => askers)).toEqual([]);
});

test("of what a chat began only those are stopped that a workflow of its waited for", () => {
  const { letters, chats, stopped, joined } = setup("a", "waited", "theirs", "beside");
  for (const id of ["waited", "theirs", "beside"])
    Object.assign(chats.get(id)!.session, { startedBy: "a", status: "running" });
  letters.send("a", "beside", "look", true);
  joined.add("theirs");
  letters.stopThose("a", new Set(["waited", "theirs"]));
  expect(stopped).toEqual(["waited"]);
  expect(chats.get("beside")!.askers).toEqual(["a"]);
});
