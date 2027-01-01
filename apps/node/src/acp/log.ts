import {
  outlivesTurn,
  pictureName,
  type SessionEvent,
  type SessionUpdate,
  stepPictureOf,
  type ToolCallUpdate,
} from "@veynode/protocol";

import { LogFile } from "../store/log-file";
import { firstIndex } from "./first-index";
import { callIn, parentOf } from "./outline";

/** How many entries share the earliest reference into an earlier part of the log. */
const BLOCK = 256;

/** What is known of an entry without reading it again. The first are the types there are. */
const IS = {
  prompt: 1 << 0,
  update: 1 << 1,
  permission: 1 << 2,
  question: 1 << 3,
  takeover: 1 << 4,
  answer: 1 << 5,
  app: 1 << 6,
  app_result: 1 << 7,
  turn_end: 1 << 8,
  error: 1 << 9,
  agent: 1 << 10,
  /** A part of the log may begin with it. */
  start: 1 << 11,
  /** It is a piece of the same text as the last one that is no `allow` or `disallow`, and goes to a page with that. */
  more: 1 << 12,
  words: 1 << 13,
  picture: 1 << 14,
  plan: 1 << 15,
  /** What a call that makes or changes a file says of it (`changedIn` of `outline.ts`). */
  file: 1 << 16,
  secret: 1 << 17,
  /** Who says it, the agent or a subagent, begins a text with it. */
  opens: 1 << 18,
  /** A file or a page that the agent shows. */
  shown: 1 << 19,
  branch: 1 << 20,
  allow: 1 << 21,
  disallow: 1 << 22,
  moved: 1 << 23,
  setup: 1 << 24,
  /** May contain the end of a Markdown link label. */
  bracket: 1 << 25,
  backtick: 1 << 26,
  attachment: 1 << 27,
  /** A tool input or location that might name a path, and a location of an edit, move or deletion. */
  place: 1 << 28,
  changedPlace: 1 << 29,
} satisfies { [T in SessionEvent["type"]]: number } & Record<string, number>;
type What = keyof typeof IS;
type Nested = { from: number; end: number; id: string | undefined; parent: string | undefined };
type Asked = Extract<SessionEvent, { type: "permission" | "question" | "takeover" | "secret" }>;

/**
 * The log of a session. What is in it stays on the disk; this knows of each entry what it is and what it is about, in
 * numbers. So a long chat takes hardly more memory than a short one, and only what somebody looks at is read.
 */
export class Log {
  readonly #file: LogFile;
  readonly #seqs: number[] = [];
  readonly #times: number[] = [];
  /** Bits of `IS`. */
  readonly #kinds: number[] = [];
  /** The first entry that each is about, of those before it: it belongs to a call, or answers a question. */
  readonly #reach: number[] = [];
  readonly #blockReach: number[] = [];
  /** At a call's beginning, its latest update. At each update, the preceding one. An App may begin it without an update. */
  readonly #previous: number[] = [];
  /** Consecutive updates under a subagent, including later updates that omit the parent. */
  readonly #nested: Nested[] = [];
  readonly #childCalls = new Set<string>();
  /** The start of each call that changed files, in order of when it first said so. */
  readonly #edits = new Map<number, number>();
  /** Where the calls, questions and Apps began, by their ids. */
  readonly #begun = new Map<string, number>();
  readonly #prompts = new Set<string>();
  readonly #running = new Set<string>();
  /** The calls that go on after the turn. */
  readonly #outlive = new Set<string>();
  /** The questions nobody has answered, and where they are. */
  readonly #open = new Map<string, number>();
  readonly #apps: { at: number; title: string; server: string }[] = [];
  /** Entries with pictures and, where there is one, the call to read instead of that single entry. */
  readonly #pictured = new Map<number, string | undefined>();
  /** By its name, the last entry with a picture. */
  readonly #pictures = new Map<string, number>();
  /** The one of them that somebody looked at last, for as long as there is room for it. */
  #shown: { at: number; event: WeakRef<SessionEvent> } | undefined;
  /** What was said or done last. What a subagent did is under its call. */
  #last: "words" | "prompt" | "other" | undefined;
  /** The subagents, by their calls, that go on with a text if they say more. */
  readonly #saying = new Set<string>();
  /** The text that the last entry is a piece of, but for what was allowed or taken back since. */
  #text: string | undefined;
  #agent: string | undefined;

  constructor(path: string) {
    this.#file = new LogFile(path, (event) => this.#take(event));
  }

  /** Nobody else wrote in it. */
  get isCurrent(): boolean {
    return this.#file.isCurrent;
  }

  /** All of it is on the disk. */
  get isWritten(): boolean {
    return this.#file.isWritten;
  }

  get length(): number {
    return this.#seqs.length;
  }

  /** The number of the last entry. */
  get seq(): number {
    return this.#seqs.at(-1) ?? 0;
  }

  /** The agent that worked in it last, where another one had it before. */
  get agent(): string | undefined {
    return this.#agent;
  }

  /** Rebuilt from the same entries on restart, branch or migration. */
  hasPrompt(id: string): boolean {
    return this.#prompts.has(id);
  }

  /** The turn has not ended. */
  get isInTurn(): boolean {
    const last = this.last(["prompt", "turn_end", "error"]);
    return last !== undefined && this.is(last, "prompt");
  }

  /** The last turn failed, and none came after it. */
  get hasFailed(): boolean {
    const last = this.last(["prompt", "turn_end", "error"]);
    return last !== undefined && this.is(last, "error");
  }

  /** The questions, permissions, takeovers and secrets that nobody has answered. */
  get open(): Asked[] {
    return [...this.#file.read([...this.#open.values()])] as Asked[];
  }

  /** The first entry that something still to come is about, as the turn goes on: what runs or waits in it has to end. */
  get awaited(): number {
    let first = Infinity;
    for (const id of this.#running) if (!this.#outlive.has(id)) first = Math.min(first, this.#begun.get(id)!);
    // What the person does by hand, or is asked to give, is beside its work, and may take them days.
    for (const [id, at] of this.#open)
      if (!this.is(at, "takeover") && !this.is(at, "secret")) first = Math.min(first, this.#begun.get(`ask ${id}`)!);
    return first;
  }

  /** Even what outlives a turn must not disappear in a gap between two parts of the log. */
  get pending(): number {
    let first = Infinity;
    for (const id of this.#running) first = Math.min(first, this.#begun.get(id)!);
    for (const i of this.#open.values()) first = Math.min(first, i);
    return first;
  }

  /** Whether a call goes on. What the log has of such a one goes to a page as it is. */
  isRunning(toolCallId: string): boolean {
    return this.#running.has(toolCallId);
  }

  is(i: number, what: What): boolean {
    return (this.#kinds[i]! & IS[what]) !== 0;
  }

  /** The first entry that this one is about, of those before it. Infinity: none. */
  reachOf(i: number): number {
    return this.#reach[i]!;
  }

  /** The earliest entry that anything from here on refers to, without walking the rest of a long log. */
  reachFrom(i: number): number {
    let first = Infinity;
    while (i < this.length && i % BLOCK !== 0) first = Math.min(first, this.#reach[i++]!);
    for (; i < this.length; i += BLOCK) first = Math.min(first, this.#blockReach[i / BLOCK]!);
    return first;
  }

  seqOf(i: number): number {
    return this.#seqs[i]!;
  }

  timeOf(i: number): number {
    return this.#times[i]!;
  }

  hasTime(at: number): boolean {
    return this.#times.lastIndexOf(at) >= 0;
  }

  /** Where the entry with this number is, or the next one there is. */
  indexOf(seq: number): number {
    return firstIndex(this.#seqs, (entry) => entry >= seq);
  }

  /** Whether anything was said or done from there on. */
  hasMore(from: number): boolean {
    for (let i = from; i < this.length; i++) if (!this.isAllowance(i)) return true;
    return false;
  }

  /** The person allowed something, or took it back: nothing was said or done by that. */
  isAllowance(i: number): boolean {
    return this.is(i, "allow") || this.is(i, "disallow");
  }

  /** The last of these, before `end`. */
  last(what: What[], end = this.length): number | undefined {
    const bits = bitsOf(what);
    for (let i = end - 1; i >= 0; i--) if (this.#kinds[i]! & bits) return i;
    return undefined;
  }

  /** The Apps that came before the entry there. */
  appsBefore(end: number): { title: string; server: string }[] {
    return this.#apps.filter(({ at }) => at < end);
  }

  /** The entries from there on. They are read as they are asked for: all of them may be more than there is room for. */
  entries(from = 0, end = this.length): Generator<SessionEvent> {
    return this.#file.read({ from, end: Math.min(end, this.length) });
  }

  /** Only the entries at the requested positions. Adjacent ones share a read. */
  selected(which: number[]): Generator<SessionEvent> {
    return this.#file.read(which);
  }

  /** Runs that might belong to a subagent, including one that has grown since the last read. */
  *nested(from: number): Generator<Readonly<Nested>> {
    if (from >= this.length) return;
    const low = firstIndex(this.#nested, (run) => run.end > from);
    for (let i = low; i < this.#nested.length; i++) yield this.#nested[i]!;
  }

  /** Only what is one of these. */
  only(what: What[], from = 0, end = this.length): Generator<SessionEvent> {
    const bits = bitsOf(what);
    const which: number[] = [];
    for (let i = from; i < end; i++) if (this.#kinds[i]! & bits) which.push(i);
    return this.#file.read(which);
  }

  /** Newest first, gathering only a block of matching positions before a caller can stop. */
  *recent(what: What, from: number): Generator<SessionEvent> {
    const which: number[] = [];
    for (let i = this.length - 1; i >= from; i--) {
      if (!this.is(i, what)) continue;
      which.push(i);
      if (which.length === BLOCK) {
        yield* this.#file.read(which);
        which.length = 0;
      }
    }
    if (which.length) yield* this.#file.read(which);
  }

  at(i: number): SessionEvent {
    const [event] = this.#file.read([i]);
    return event!;
  }

  /** Just the entries of this call, in log order. Stop at -1 if an App came before the first update. */
  #indices(at: number, end: number): number[] {
    const which: number[] = [];
    for (let i = this.#previous[at]!; i >= 0; i = this.#previous[i]!) {
      if (i < end) which.push(i);
      if (i === at) break;
    }
    return which.reverse();
  }

  /** All it has of one tool call before the entry at `end`. */
  about(toolCallId: string, end = this.length): SessionEvent[] {
    const at = this.#begun.get(toolCallId);
    if (at === undefined || at >= end) return [];
    try {
      return [...this.#file.read(this.#indices(at, end))];
    } catch (error) {
      // The agent goes on, and a page is told what comes, also when the disk is gone.
      console.warn("What a chat has of a step cannot be read:", error);
      return [];
    }
  }

  /** All that is before `end` of each call that made or changed files, as far as the agent says: one after the other. */
  *changes(end = this.length): Generator<SessionEvent[]> {
    const calls: number[][] = [];
    for (const [at, first] of this.#edits) {
      if (first >= end) break;
      calls.push(this.#indices(at, end));
    }
    const entries = this.#file.read(calls.flat());
    try {
      for (const { length } of calls) yield Array.from({ length }, () => entries.next().value as SessionEvent);
    } finally {
      entries.return(undefined);
    }
  }

  /** A picture in a call goes with the whole call. Do not read the picture once just to find that out. */
  picturesBefore(end: number): { others: Generator<SessionEvent>; calls: Set<string> } {
    const others: number[] = [];
    const calls = new Set<string>();
    for (const [i, call] of this.#pictured) {
      if (i >= end) break;
      if (call === undefined) others.push(i);
      else calls.add(call);
    }
    return { others: this.#file.read(others), calls };
  }

  /** The entry with the picture of this name. It is asked for again and again, as a large one goes in parts. */
  withPicture(name: string): SessionEvent | undefined {
    const at = this.#pictures.get(name);
    if (at === undefined) return undefined;
    const known = this.#shown?.at === at ? this.#shown.event.deref() : undefined;
    const event = known ?? this.at(at);
    this.#shown = { at, event: new WeakRef(event) };
    return event;
  }

  /** Adds an entry. It is on the disk after `write`. */
  add(event: SessionEvent): void {
    this.#take(event);
    this.#file.add(event);
  }

  /** Lets go of the entry there and all after it. To be read anew then. */
  cut(i: number): void {
    this.#file.cut(i);
  }

  /** Without a place: all of it. */
  textBefore(i?: number): Generator<string> {
    return this.#file.textBefore(i);
  }

  write(): void {
    this.#file.write();
  }

  writeSoon(): void {
    this.#file.writeSoon();
  }

  /**
   * What the entry is, and what it is about that began before it, as a page puts them together (`timeline.ts` of the
   * chat). A part may begin with a prompt, or where the agent says something after it did something, as all it does
   * between two things it says is one row.
   */
  #take(event: SessionEvent): void {
    const i = this.length;
    this.#seqs.push(event.seq);
    this.#times.push(event.at);
    this.#kinds.push(IS[event.type]);
    this.#reach.push(Infinity);
    if (i % BLOCK === 0) this.#blockReach.push(Infinity);
    this.#previous.push(-1);
    // What the person allows or takes back while the agent speaks does not end its text.
    const isAllowance = event.type === "allow" || event.type === "disallow";
    const text = this.#text;
    if (!isAllowance) this.#text = undefined;

    const call = callIn(event);
    const parent = event.type === "update" ? parentOf(event.update) : call && parentOf(call);
    if (call) this.#takeCall(i, call, parent);
    switch (event.type) {
      case "prompt":
        if (event.id) this.#prompts.add(event.id);
        // A retry marks the previous failure as past. A command's output can belong to the preceding prompt.
        if (!event.again && this.#last !== "prompt") this.#mark(i, "start");
        this.#last = "prompt";
        for (const block of event.content) {
          if (block.type === "image") this.#takePicture(i, block.data);
          if (block.type === "resource_link") this.#mark(i, "attachment");
        }
        break;
      case "update":
        this.#takeUpdate(i, event.update, text, parent);
        if (parent !== undefined || (call && this.#childCalls.has(call.toolCallId))) {
          const id = call?.toolCallId;
          if (id !== undefined) this.#childCalls.add(id);
          const last = this.#nested.at(-1);
          if (last?.end === i && last.id === id && last.parent === parent) last.end++;
          else this.#nested.push({ from: i, end: i + 1, id, parent });
        }
        break;
      case "permission":
      case "question":
      case "takeover":
      case "secret": {
        const id = event.type === "permission" ? event.toolCall.toolCallId : undefined;
        if (event.type === "question" && event.toolCallId) this.#isAbout(i, event.toolCallId);
        this.#begun.set(`ask ${event.requestId}`, (id === undefined ? undefined : this.#begun.get(id)) ?? i);
        if (event.type !== "permission") this.#last = "other";
        this.#open.set(event.requestId, i);
        break;
      }
      case "answer":
        this.#isAbout(i, `ask ${event.requestId}`);
        this.#open.delete(event.requestId);
        break;
      case "app": {
        const { id: appId, title, server } = event.app;
        const id = event.app.toolCallId ?? appId;
        // Nobody else says of it that it runs, when the agent's call is not there yet.
        if (this.#begin(i, id)) this.#running.add(id);
        this.#begun.set(`app ${appId}`, this.#begun.get(id)!);
        this.#apps.push({ at: i, title, server });
        break;
      }
      case "app_result":
        this.#isAbout(i, `app ${event.appId}`);
        this.#running.delete(event.appId);
        break;
      case "turn_end":
      case "error":
        for (const id of this.#running) {
          if (this.#outlive.has(id) && event.type === "turn_end") continue;
          this.#isAbout(i, id);
          this.#running.delete(id);
        }
        break;
      case "agent":
        this.#agent = event.agent;
        break;
    }
  }

  #takeCall(i: number, call: ToolCallUpdate, parent: string | undefined): void {
    const { toolCallId: id, status } = call;
    if (parent !== undefined) this.#isAbout(i, parent);
    const isNew = this.#begin(i, id, parent === undefined);
    if (isNew && parent !== undefined) this.#saying.delete(parent);
    const at = this.#begun.get(id)!;
    this.#previous[i] = this.#previous[at]!;
    this.#previous[at] = i;
    if (status === "completed" || status === "failed") this.#running.delete(id);
    else if (status || isNew) this.#running.add(id);
    if (outlivesTurn(call)) this.#outlive.add(id);
    for (const part of call.content ?? []) {
      const picture = stepPictureOf(part);
      if (picture) this.#takePicture(i, picture.data, id);
    }
    if (call.locations?.length || (call.rawInput && typeof call.rawInput === "object")) this.#mark(i, "place");
    if (call.locations?.length && (call.kind === "edit" || call.kind === "delete" || call.kind === "move"))
      this.#mark(i, "changedPlace");
    if (call.kind === "edit" || call.content?.some(({ type }) => type === "diff")) {
      this.#mark(i, "file");
      if (!this.#edits.has(at)) this.#edits.set(at, i);
    }
  }

  /** `before`: the text that the entry before it is a piece of. */
  #takeUpdate(i: number, update: SessionUpdate, before: string | undefined, parent: string | undefined): void {
    const { sessionUpdate } = update;
    if (sessionUpdate === "plan") this.#mark(i, "plan");
    if (sessionUpdate === "compaction_update") this.#begin(i, `compaction ${update.compactionId}`, false);
    if (sessionUpdate !== "agent_message_chunk" && sessionUpdate !== "agent_thought_chunk") return;
    this.#text = sessionUpdate;
    if (before === sessionUpdate) this.#mark(i, "more");
    const { content } = update;
    const isWords = sessionUpdate === "agent_message_chunk" && content.type === "text";
    if (isWords) {
      this.#mark(i, "words");
      if (content.text.includes("`")) this.#mark(i, "backtick");
      if (content.text.endsWith("]") || content.text.includes("](")) this.#mark(i, "bracket");
    }
    if (content.type === "resource_link") this.#mark(i, "shown");
    if (sessionUpdate === "agent_message_chunk" && content.type === "image") this.#takePicture(i, content.data);
    if (parent !== undefined) {
      this.#isAbout(i, parent);
      if (!isWords) this.#saying.delete(parent);
      else if (content.text && !this.#saying.has(parent)) {
        this.#mark(i, "opens");
        this.#saying.add(parent);
      }
    } else if (sessionUpdate === "agent_thought_chunk" || content.type !== "text") this.#last = "other";
    else if (!isWords || content.text) {
      if (isWords && this.#last !== "words") {
        this.#mark(i, "start");
        this.#mark(i, "opens");
      }
      this.#last = "words";
    }
  }

  #takePicture(i: number, data: string, call?: string): void {
    this.#pictured.set(i, call);
    this.#mark(i, "picture");
    this.#pictures.set(pictureName(data), i);
  }

  #mark(i: number, what: What): void {
    this.#kinds[i]! |= IS[what];
  }

  /** Whether that is known. */
  #isAbout(i: number, key: string): boolean {
    const first = this.#begun.get(key);
    if (first === undefined) return false;
    if (first < i) {
      this.#reach[i] = Math.min(this.#reach[i]!, first);
      const block = Math.floor(i / BLOCK);
      this.#blockReach[block] = Math.min(this.#blockReach[block]!, first);
    }
    return true;
  }

  /** Whether it begins here. `isOwn`: of the agent itself, and not of a subagent. */
  #begin(i: number, key: string, isOwn = true): boolean {
    if (this.#isAbout(i, key)) return false;
    this.#begun.set(key, i);
    if (isOwn) this.#last = "other";
    return true;
  }
}

const bitsOf = (what: What[]): number => what.reduce((bits, one) => bits | IS[one], 0);
