/** The page around the app that speed.ts measures: three computers with many chats, two of them long, all made up. */
import { recorded } from "../src/node/recorded";

const CHATS = 240;
const FOLDERS = 15;
const TURNS = 40;
/** Those that speed.ts opens, both on the computer that the page is on. */
const LONG = ["long-a", "long-b"];

const ANSWER = `The **page** reads \`next.ts\` and then:

- one point with \`code\`
- another point that is long enough to go over the line on a phone

\`\`\`ts
export function next(times: number[], now: number) {
  return times.find((t) => t > now)
}
\`\`\`

| a | b |
|---|---|
| 1 | 2 |

And a last paragraph with some more words, so that it has a few lines of its own.`;

function longLog(at: number) {
  const events: object[] = [];
  const add = (event: object) => events.push({ seq: events.length + 1, at: at + events.length * 1000, ...event });
  for (let turn = 0; turn < TURNS; turn++) {
    add({ type: "prompt", content: [{ type: "text", text: `Question ${turn}: how does the page pick its times?` }] });
    for (let nth = 0; nth < 4; nth++) {
      const call = { toolCallId: `${turn}-${nth}`, title: `Read file${nth}.tsx`, kind: "read", status: "completed" };
      add({ type: "update", update: { sessionUpdate: "tool_call", ...call } });
    }
    const text = `## Part ${turn}\n\n${ANSWER}`;
    add({ type: "update", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } });
    add({ type: "turn_end", stopReason: "end_turn" });
  }
  return events;
}

const computers = [recorded.computers.mac, recorded.computers.mini, recorded.computers.linux];
const last = Math.max(...computers.flatMap((one) => one.hello.sessions.map((s: any) => s.updatedAt)));
const models = computers.map((one) =>
  one.hello.sessions.filter((s: any) => s.agent && !s.parentSessionId && s.title !== "New chat").slice(0, 4),
);
for (let nth = 0; nth < CHATS; nth++) {
  const which = nth < LONG.length ? 0 : nth % computers.length;
  const pc = computers[which];
  const model = models[which]![nth % models[which]!.length];
  const id = LONG[nth] ?? `made-up-${nth}`;
  // The long ones are the newest, so that they are on the screen without scrolling.
  const at = last + 60_000 - nth * 3_600_000;
  const quiet = { asking: undefined, busySince: undefined, takeover: undefined, unseen: undefined };
  const plain = { ...model, ...quiet, background: undefined, pinnedAt: undefined };
  const title = `Made-up chat ${nth}`;
  const cwd = `/Users/mara/code/project-${LONG.includes(id) ? 0 : nth % FOLDERS}`;
  pc.hello.sessions.push({ ...plain, id, title, cwd, createdAt: at, updatedAt: at, status: "idle" });
  const log = structuredClone(pc.sessions[model.id]);
  pc.sessions[id] = LONG.includes(id) ? { ...log, events: longLog(at - 9_000_000) } : log;
}

// Only now: it takes what was recorded as it starts.
const { demo } = await import("../src/node/node");

const app = document.querySelector("iframe")!;
let hear: (data: string) => void;
const { connect } = demo;
demo.connect = (computer, told, ...rest) => {
  if (!computer) hear = told;
  return connect(computer, told, ...rest);
};
const tell = (event: object) => hear(JSON.stringify(event));

Object.assign(window, {
  /** What an agent says, a few words at a time, as often as a node tells of it. */
  async write(sessionId: string, times: number, every: number) {
    const session = {
      ...recorded.computers.mac.hello.sessions.find((s: any) => s.id === sessionId),
      status: "running",
    };
    tell({ event: "session", session });
    for (let nth = 0; nth < times; nth++) {
      const text = nth % 12 === 11 ? "\n\n" : "some more words of it ";
      const update = { sessionUpdate: "agent_message_chunk", content: { type: "text", text } };
      const entry = { seq: 100_000 + nth, at: Date.now(), type: "update", update };
      tell({ event: "log", sessionId, entries: [entry] });
      await new Promise((done) => setTimeout(done, every));
    }
  },
});
app.src = "/demo/start?theme=light&on=phone&to=/";
