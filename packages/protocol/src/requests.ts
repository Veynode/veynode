import { z } from "zod";

import { accountEmail, provider } from "./account";
import { MOST_APP_TOOLS, MOST_VIEW_STATE, OWN_APPS, viewStateSize } from "./apps";
import { LONGEST_COPY } from "./channels";
import { commandKey } from "./command";
import { COMPUTER_PERMISSIONS } from "./computer-use";
import { type Config, PINNED_TOOLS, PREVENT_SLEEP, SYNC_SINCE } from "./config";
import { MOST_GIVEN, SAME_NAMES } from "./disk";
import type { PushAddress } from "./notices";
import { scheduledConfig } from "./scheduled";
import { MOST_ADDRESS, MOST_ICON, siteIn } from "./web";

const sessionId = z.string().min(1);
const seq = z.number().int().min(1);

/** What the person chose from the list after an @, on another computer: its name may be another one by now. */
const farMention = z.object({
  name: z.string().min(1).max(300),
  kind: z.enum(["server", "app", "computer"]),
  of: z.string().max(1000).optional(),
  on: z.string().min(1).max(200),
  called: z.string().max(300).optional(),
});
const promptContent = z.discriminatedUnion("type", [
  /** `mentions`: since `SERVERS_ELSEWHERE_SINCE`. An older node only has the words. */
  z.object({ type: z.literal("text"), text: z.string(), mentions: z.array(farMention).max(100).optional() }),
  z.object({ type: z.literal("image"), data: z.string(), mimeType: z.string().startsWith("image/") }),
  /** The node keeps it with the session. The agent gets its path and the log a `resource_link`, not what is in it. */
  z.object({ type: z.literal("file"), name: z.string().min(1), mimeType: z.string().optional(), data: z.string() }),
  /** A file on the node's computer. It stays where it is, so the agent also changes that one and no copy. */
  z.object({ type: z.literal("path"), path: z.string().min(1) }),
]);
/** What a person can put in a prompt: text and pictures as ACP has them, and files. `data` is base64. */
export type PromptContent = z.infer<typeof promptContent>;

const prompt = z.array(promptContent).min(1);

/** `agent`: its own program is started in it. `wsl`: the shell of that Linux, one of `terminal/wsl`. Without `cwd`: home. */
const terminalStart = z.object({
  agent: z.string().optional(),
  cwd: z.string().optional(),
  wsl: z.string().min(1).max(200).optional(),
});

const answer = z.discriminatedUnion("kind", [
  /** One of a permission request's options. */
  z.object({ kind: z.literal("option"), optionId: z.string() }),
  /** A question's fields, by name. */
  z.object({
    kind: z.literal("form"),
    content: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])),
  }),
  /** `refused`: of what the person is to do by hand, that it is not to be done at all. Without it they only skip it. */
  z.object({ kind: z.literal("decline"), refused: z.literal(true).optional() }),
  /** What the agent asked the person to do by hand: whether they did it, and what they say of it. */
  z.object({ kind: z.literal("handed_back"), done: z.boolean(), note: z.string().max(2000).optional() }),
]);
export type Answer = z.infer<typeof answer>;

const password = z.string().min(1).max(1000);
/** The code after `vn login`, alone or with all of the line around it. */
const loginCode = z.string().trim().min(1).max(2000);
/** Where the account is, when that is not veynode.com: the address of a gateway of one's own. */
const gateway = z
  .url({ protocol: /^https?$/ })
  .max(500)
  .optional();

/** What the computers of an account know one of them by. */
const device = z.string().min(1).max(200);
const near = z.string().min(1).max(4000).optional();
/**
 * Where a chat goes on at another computer: `back` in the chat and the folder it was in there before, `beside` in a new
 * folder, or in the `copy` itself, on a new branch.
 */
const into = z.enum(["back", "beside", "copy"]);
/** The paths in the repository of files such as `.env`, which Git ignores. */
const envPath = z.string().min(1).max(1000);
/**
 * Those that go along, each with what the person was told of it (`EnvChange`): one that is there is only replaced when that
 * is still so.
 */
const envFiles = z.array(z.object({ path: envPath, is: z.enum(["new", "changed", "both"]) })).max(50);
/** What is in such files, by their paths, as hashes: `-` where there is none, `?` for what is no small file. */
const envHashes = z.record(envPath, z.string().max(64));
/** One time that a chat went to another computer. Both sides keep it. */
const move = z.uuid();
/** One time that a project is brought to a computer. Who asks once more, as an answer was lost, asks with the same. */
const setupId = z.uuid();
/**
 * What is brought. `from`: the computer that has it, and `path` its folder there. `within`: the folder in that where the
 * chat works. `under`: the folder here that it comes into, if the person chose one. `changes`: also what is not committed.
 */
const bringing = {
  from: device,
  path: z.string().min(1).max(4000),
  within: z.string().max(4000),
  name: z.string().min(1).max(300),
  fromHome: z.string().max(4000).optional(),
  under: z.string().min(1).max(4000).optional(),
  changes: z.boolean(),
  env: z.boolean(),
  install: z.boolean(),
};
/** `bring`: the project is not there yet and comes along first, into the folder `under` if the person chose one. */
const moving = z.object({
  sessionId,
  to: device,
  near,
  into,
  bring: z.object({ id: setupId, under: z.string().min(1).max(4000).optional() }).optional(),
  agent: z.string().optional(),
  env: envFiles.optional(),
  install: z.boolean().optional(),
});
/** The hash of one of Git's. */
const commit = z.string().regex(/^[0-9a-f]{40,64}$/);
const chosenIcon = z.object({ kind: z.string().max(32), color: z.string().max(32).optional() });
/**
 * The picture a person gave a folder, a terminal or a computer, by the names the page knows it by. Without `color` it
 * has its usual one.
 */
export type ChosenIcon = z.infer<typeof chosenIcon>;

const setting = z.union([z.string(), z.boolean()]);

const appId = z.string().min(1);

const instead = z.string().optional();
const pixels = z.number().int().min(1).max(4000);
/** A picture of a whole page is many times as high as it is wide. */
const within = z.object({ width: pixels, height: z.number().int().min(1).max(8000) }).optional();
const channel = z.number().int().min(0).max(0xffffffff);
/** How much of a terminal fits where a page shows it. */
const grid = { cols: z.number().int().min(2).max(1000), rows: z.number().int().min(1).max(500) };

/** Its name is a part of its tools' names, as the agents see them. */
export const serverName = z
  .string()
  .regex(
    /^[A-Za-z0-9][\w .-]{0,39}$/,
    "A name has up to 40 letters, digits, spaces, dots, - and _, and begins with a letter or a digit",
  );
export const agentName = z.string().trim().min(1, "It needs a name").max(40, "A name has up to 40 characters");
const serverUrl = z.url({ protocol: /^https?$/, error: "This is not a web address" });
const pairs = z.record(z.string().min(1), z.string());
const serverConfig = z.union([
  /** A program on this computer, as in a terminal, but no shell runs it. */
  z.object({ command: z.string().trim().min(1), env: pairs }),
  z.object({ url: serverUrl, headers: pairs }),
]);
export type McpServerConfig = z.infer<typeof serverConfig>;
/** Null: the value it has. The page does not know it, as it may be a secret. */
const changedPairs = z.record(z.string().min(1), z.string().nullable());
const changedConfig = z.union([
  z.object({ command: z.string().trim().min(1), env: changedPairs }),
  z.object({ url: serverUrl, headers: changedPairs }),
]);

const themeName = z.string().min(1).max(200);
const terminalConfig = z.object({
  theme: themeName,
  fontFamily: z.string().min(1).max(200),
  fontSize: z.number().min(8).max(32),
});
const editorConfig = z.object({ theme: themeName });
/** However it is written, what is kept is the name that a page's host is compared with. */
const site = z
  .string()
  .max(300)
  .overwrite((text) => siteIn(text) ?? "")
  .min(1, "A site is a name only, as bank.example");
const signIn = z.object({
  name: serverName,
  client: z
    .object({ id: z.string().trim().min(1).max(500), secret: z.string().trim().max(2000).optional() })
    .optional(),
});
/** `sessionId`: the one it is for, on the computer that asks. `by`: on whose behalf. */
const forServer = { name: serverName, sessionId, by: z.enum(["agent", "person"]) };
const call = z.string().min(1).max(100);
const webConfig = z.object({ engine: z.string().min(1).max(40), closedToAgents: z.array(site).max(1000) });
const webAddress = z.string().max(MOST_ADDRESS);
const computerName = z.string().trim().min(1).max(100);
/** What the person sets, in Settings or by hand in `config.json`. A new one is a line here, in `Config` and in its default. */
export const settings = z.object({
  terminal: terminalConfig,
  editor: editorConfig,
  computerUse: z.boolean(),
  remoteCommands: z.boolean(),
  windowShots: z.boolean(),
  taskbar: z.boolean(),
  trayIcon: z.boolean(),
  folderMenu: z.boolean(),
  autoUpdate: z.boolean(),
  favorites: z.array(z.string().min(1).max(4000)).max(100),
  pinnedApps: z.array(z.object({ server: serverName, tool: z.string().min(1).max(200) })).max(100),
  pinnedTools: z.array(z.enum(PINNED_TOOLS)).max(PINNED_TOOLS.length).optional(),
  preventSleep: z.enum(PREVENT_SLEEP),
  syncChats: z.boolean(),
  syncSince: z.enum(SYNC_SINCE),
  suggestApps: z.boolean(),
  directLines: z.boolean(),
  web: webConfig,
  git: z.boolean(),
  gitAutoUpdate: z.boolean(),
  icon: chosenIcon.optional(),
  name: computerName.optional(),
}) satisfies z.ZodType<Omit<Config, "problem">>;

const base64url = (bytes: number) =>
  z.string().regex(new RegExp(`^[\\w-]{${Math.ceil((bytes * 4) / 3)}}$`), "This is not a key");
/** `Notice` */
const notice = z.object({
  sessionId: z.string(),
  title: z.string(),
  body: z.string(),
  task: z.string().optional(),
  take: z.string().optional(),
  start: z.object({ cwd: z.string().optional() }).optional(),
});
const endpoint = z.url({ protocol: /^https$/ }).max(2000);
const pushAddress = z.object({
  endpoint,
  p256dh: base64url(65),
  auth: base64url(16),
  publicKey: base64url(65),
  privateKey: base64url(32),
  app: z
    .url({ protocol: /^https?$/ })
    .max(2000)
    .optional(),
}) satisfies z.ZodType<PushAddress>;

/** Absolute paths. */
const folders = z.array(z.string()).max(20);
/** From the root of that computer on. */
const diskPath = z.string().min(1).max(4000);
const diskPaths = z.array(diskPath).min(1).max(5000);
/** A place in a picture, from 0 to 1 each way. */
const part = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
/** Files that only the page has, which it gives on this channel: see `FileWanted`. */
const given = z.object({
  channel,
  items: z
    .array(
      z.object({
        path: diskPath,
        folder: z.literal(true).optional(),
        bytes: z.number().int().min(0).optional(),
        changed: z.number().int().min(0),
      }),
    )
    .min(1)
    .max(MOST_GIVEN),
});
/** So much base64 the picture of one that is dragged has at most. */
export const MOST_DRAGGED_PICTURE = 400_000;
/**
 * Files as an app gets them that they are dragged over: `names` are not on its computer yet, and `picture` is what is seen
 * of one while it is dragged, in base64. With `copies` none is moved.
 */
const dragged = z.union([
  z.object({ paths: diskPaths, copies: z.literal(true).optional() }),
  z.object({
    names: z
      .array(
        z.object({
          name: z.string().min(1).max(255),
          folder: z.literal(true).optional(),
          picture: z.string().max(MOST_DRAGGED_PICTURE).optional(),
        }),
      )
      .min(1)
      .max(5000),
  }),
]);
/** What gets those, as in `disk/copy`, to the folder that the app names. */
const fetched = z.object({ id: z.string().min(1).max(100), from: z.union([device, given]), paths: diskPaths });
/** So much of a file goes from one computer to another at once. */
export const MOST_PIECE = 1024 * 1024;

/** Of a subagent: the call that started it, the number of an agent of a workflow, and where a part of its talk ends. */
const toolCallId = z.string().min(1).max(500);
const agentNumber = z.number().int().min(0);
const cursor = z.string().min(1).max(200);

/** What a browser can ask of a node, by method. */
const requestSchemas = {
  /**
   * Every agent there could be on this computer, and how it is now. Each is asked, so this takes a second. `quick`: only
   * which there are, without their versions and sign-ins.
   */
  "agent/list": z.object({ quick: z.boolean().optional() }),
  /** The agents there are to install, from the public registry of ACP. */
  "agent/store": z.object({}),
  /** How large one of them is, in bytes. Null when nobody says. */
  "agent/size": z.object({ id: z.string() }),
  /**
   * Gets one of them, or its newer version, and tries whether it starts: null, when it is there. One that Veynode knows
   * by itself comes with the command of its maker, which nobody sees run. `inTerminal`: the answer is a session that is
   * a terminal, where that command stands behind the prompt, for the person to start.
   */
  "agent/install": z.object({ id: z.string(), inTerminal: z.boolean().optional() }),
  /** The own program of one that `updates` gets its newest version. It answers when that is there. */
  "agent/update": z.object({ id: z.string() }),
  /** A program of the person's own that speaks ACP on its standard input and output. It is kept if it starts. */
  "agent/add": z.object({ name: agentName, command: z.string().trim().min(1).max(4000), env: pairs }),
  /** One that was installed or added. Its chats stay. */
  "agent/remove": z.object({ id: z.string() }),
  "agent/sign_ins": z.object({ id: z.string() }),
  /**
   * `way`: one of `agent/sign_ins`. In a terminal it answers with the session that is one. In a browser it answers when
   * the person is signed in; `agent_sign_in` tells the page's address, where it is known. With a key it is given `keys`,
   * by the names of its `variables`: it answers once the agent takes them, and has them from then on.
   * Without `way` the agent's own program does it in a terminal, for one that `signsIn`.
   */
  "agent/sign_in": z.object({
    id: z.string(),
    way: z.string().optional(),
    keys: pairs.optional(),
    /** A name of the page's own for this sign-in in a browser. */
    attempt: z.string().max(100).optional(),
    /** The `attempt` that was begun before the connection was lost, and none anew. */
    goesOn: z.boolean().optional(),
  }),
  /** What the page gave the person for the agent, where `agent_sign_in` said `takesCode`. */
  "agent/sign_in_code": z.object({ id: z.string(), code: z.string().trim().min(1).max(4000) }),
  /** The person does not want to sign in after all. */
  "agent/sign_in_stop": z.object({ id: z.string() }),
  /**
   * A session to be: its agent starts, so that it says what it can be set to. Only this connection knows of
   * it, and it goes with the connection or when the connection creates another, until its first prompt makes
   * it a session like the others. Without `cwd` it gets an empty folder of its own. `config`: settings by id, set in
   * this order.
   */
  "session/create": z.object({
    agent: z.string(),
    cwd: z.string().optional(),
    /** See `Session.folders`. */
    folders: folders.optional(),
    config: z.record(z.string(), setting),
  }),
  /**
   * Begins a chat whose project is still to come from another computer (`Setup`). It is there at once, and a kept one:
   * what is written in it waits, and its agent starts once the project is there. `prompt`: the first message, with its id.
   */
  "session/set_up": z.object({
    id: setupId,
    ...bringing,
    agent: z.string(),
    config: z.record(z.string(), setting),
    prompt: prompt.optional(),
    promptId: z.string().min(1).max(100).optional(),
  }),
  /**
   * What the person does about `SessionState.setup`. `anyway`: the agent begins without the dependencies. `fix`: it is
   * asked to see to them first. `git`: macOS is to install it.
   */
  "session/setup": z.object({ sessionId, to: z.enum(["again", "anyway", "fix", "stop", "git"]) }),
  /**
   * The log after `after`, which is what the page has (0: nothing), and from then on every new entry. Of a long log only
   * the last part comes, and the answer says with `earlier` that there is more before it. The tool calls that have ended
   * are without their long texts (`left-out.ts`), and say so with `_meta.veynode.more`. The larger pictures are there by
   * their names (`pictures.ts`).
   * `from`: where the reader is, further up. The part then begins no later than with that entry.
   * `windowed`: the reader can fetch intervening turns with `session/later` when jumping to an old message.
   * `at`: when the entry `after` was. A log without one of then was put back to a day before, and went on: all of it is
   * new.
   * `knows`: the lists of commands that the page has, each as `commandsAs` of an answer. Most chats have the same.
   */
  "session/open": z.object({
    sessionId,
    after: z.number().int().min(0),
    at: z.number().optional(),
    from: z.number().int().optional(),
    windowed: z.literal(true).optional(),
    knows: z.array(z.string().max(40)).max(20).optional(),
  }),
  /** The part of the log before an entry that began one: the `seq` of its `earlier`. */
  "session/earlier": z.object({ sessionId, before: z.number().int() }),
  /** The part that begins with an entry, for a page that let go of what is from there on. */
  "session/later": z.object({ sessionId, from: z.number().int() }),
  /** Of all that is before such an entry only the calls that changed files, what has pictures, or the Apps. */
  "session/pick": z.object({ sessionId, before: z.number().int(), what: z.enum(["edits", "pictures", "apps"]) }),
  /**
   * A picture of the session, in parts: the one from byte `from` on comes on `channel`, just before the answer.
   * `within`: a copy no larger than that, in px, which comes whole. Without it, it is the picture itself.
   */
  "session/picture": z.object({
    sessionId,
    name: z.string().min(1).max(200),
    within,
    from: z.number().int().min(0),
    channel,
  }),
  /**
   * The pull requests of the branches its chats worked on, by the chat: of several chats on one branch only the one used
   * last has it. Since `PULLS_SINCE`. A page asks while it shows them.
   */
  "session/pulls": z.object({}),
  /**
   * Finds what the person and the agents said, in the chats of the list and the archived ones, those used last first. Each
   * word has to be in the message, or in the title, the folder or the agent of its chat, or in `computer`, which is what
   * the page calls this one. An answer comes after a moment with what was found by then. With its `next` as `after` it goes
   * on. The next search of a page ends the one before.
   */
  "session/search": z.object({
    text: z.string().trim().min(1).max(200),
    computer: z.string().optional(),
    after: z.object({ at: z.number(), id: z.string() }).optional(),
  }),
  /**
   * All the messages of one chat, of those that `session/search` looks through, that have each of the words. `orMost`:
   * when none has them all, those that have the most of them. The newest 1000 at most. The next one of a page ends the one
   * before.
   */
  "session/find": z.object({ sessionId, text: z.string().trim().min(1).max(200), orMost: z.boolean().optional() }),
  /** All the log has of one tool call, with its long texts. */
  "session/call": z.object({ sessionId, toolCallId: z.string() }),
  /**
   * What one subagent says and does, for its tab (`SubagentTalk`). Without a cursor its last part. `after`, a former
   * `next`: only what came since, and with `anew` it is another file now. `before`, a former `earlier`: the part before.
   * Since `SUBAGENT_TABS_SINCE`.
   */
  "session/subagent": z.object({
    sessionId,
    call: toolCallId,
    agent: agentNumber.optional(),
    after: cursor.optional(),
    before: cursor.optional(),
  }),
  /** One call of a subagent whole, as `session/call` has one of the log. Since `SUBAGENT_TABS_SINCE`. */
  "session/subagent_call": z.object({ sessionId, call: toolCallId, agent: agentNumber.optional(), toolCallId }),
  /** No more new entries, please. */
  "session/leave": z.object({ sessionId }),
  /**
   * No new entries until `session/open` asks for what came meanwhile: the page is hidden. All else goes on, such as its
   * state, and it still counts as open there.
   */
  "session/pause": z.object({ sessionId }),
  /** `id`: made by the page. Asked again with the same, after a connection that went before the answer, it is sent once. */
  "session/prompt": z.object({
    sessionId,
    prompt,
    id: z.string().min(1).max(100),
    /** Only into a session that still waits for its first, and for nobody else's. */
    first: z.literal(true).optional(),
    /** The tab beside the chat that the person had in front last on this device, for their agent to know which "this" is. Since 166. */
    front: z.string().max(200).optional(),
  }),
  /** The same, but sent at that time. It waits in `SessionState.later`, and `session/unqueue` takes it back. */
  "session/send_later": z.object({
    sessionId,
    prompt,
    id: z.string().min(1).max(100),
    at: z.number().int().positive(),
  }),
  /** Takes a waiting prompt back. `again`: also one that was taken a moment ago, whose answer did not come. */
  "session/unqueue": z.object({ sessionId, promptId: z.string(), again: z.literal(true).optional() }),
  /**
   * Runs a command of the person's in the session's folder, as `!` does in Claude Code. When it is over, the agent gets it
   * with what it printed, as a prompt. The answer comes then.
   */
  "session/shell": z.object({ sessionId, command: z.string().trim().min(1).max(20_000) }),
  /**
   * What was asked in this session, and before that in others in the same folder: the last ones, the newest at the end.
   * Also for a session to be.
   */
  "session/prompts": z.object({ sessionId }),
  /** What was sent with that prompt of the log, for the composer: it is to be sent once more, another way. */
  "session/sent": z.object({ sessionId, seq }),
  /**
   * Sends this in the place of that prompt: it and all that came after it goes from the log, and the agent forgets it
   * too. Files stay unless the person chooses a restore preview. `id`: as for `session/prompt`. Not while the agent works. What has run in the
   * background since before that prompt is in the way, unless `stops` says that it is to end.
   */
  "session/edit": z.object({
    sessionId,
    seq,
    prompt,
    id: z.string().min(1).max(100),
    stops: z.boolean().optional(),
    restore: z.string().uuid().optional(),
  }),
  "session/restore_preview": z.object({ sessionId, seq }),
  /** The titles of what `session/edit` of that prompt would need `stops` for. */
  "session/edit_stops": z.object({ sessionId, seq }),
  /**
   * Begins another chat that has all that was said before that prompt. Without one it is a copy of the whole chat, which
   * may not be at work then. This one stays as it is.
   */
  "session/branch": z.object({ sessionId, seq: seq.optional() }),
  /**
   * Has a chat go on at another computer of the account, `to`: its node gets all that was said, and the repository's
   * commits and changes that it does not have. When it has them the chat here is archived. `near`: a folder there, as in
   * `session/places`. `agent`: which one goes on with it, else the same if that is there. `env`: which of the files that
   * `session/places` named come along. `install`: the packages of the project are installed there, in a terminal.
   */
  "session/move": moving,
  /** The same once its agent is done, also with what is written to it until then: `Session.move`. */
  "session/move_when_done": moving,
  /**
   * Has it go on at the computer it was at last (`Session.wasOn`), in the chat and the folder it was in, as it did then:
   * at once, or when its agent is done. When there is something to ask the person first it stays: `session/places` says
   * what. `install`: also there when the lock file is another one.
   */
  "session/move_back": z.object({ sessionId, install: z.boolean().optional() }),
  /** It does not go on elsewhere after all. Fails when it is on its way. */
  "session/stay": z.object({ sessionId }),
  /**
   * Where a chat could go on at that computer. `near`: a folder there that the person chose. In a copy of the repository
   * it is that copy, and any other is where the new folder comes. Without it the node there looks for a copy.
   */
  "session/places": z.object({ sessionId, to: device, near }),
  /**
   * The same from one node to the other. `roots`: the first commits of the repository. `commits`: the last ones. `name`:
   * of its folder, and `inHome`: where that is in the home folder. `title`: of the chat, for the name of the new folder.
   */
  "session/find_copy": z.object({
    roots: z.array(commit).min(1).max(100),
    commits: z.array(commit).min(1).max(1000),
    name: z.string().max(300),
    inHome: z.string().max(4000).optional(),
    title: z.string().max(1000),
    /**
     * The chats that this one was at other computers, the last one first: it may go back to one of them. `move`: the last
     * one that chat had a part in, as far as this one knows.
     */
    chats: z.array(z.object({ chat: sessionId, move })).max(50),
    near,
    /** The files such as `.env` that it has, to hear of these too. */
    env: z.array(envPath).max(50),
  }),
  /** One node gives another a chat to go on with, and what its repository there does not have. */
  "session/take": z.object({
    move,
    /** What it was on the other computer, and what that is called. */
    from: z.object({ sessionId, computer: z.string().max(200), device }),
    title: z.string().max(1000),
    agent: z.string(),
    /** The settings of its agent, as in `SessionState.config`. */
    config: z.array(z.record(z.string(), z.unknown())).max(100),
    icon: chosenIcon.optional(),
    /** The log as it is on the disk, packed with gzip, in base64. For `back` only what that chat does not have. */
    log: z.string(),
    /** What was sent with its prompts, the pages of its Apps, and what these keep. `path`: in the folder of these. `data`: base64. */
    files: z.array(
      z.object({ of: z.enum(["files", "views", "app-states"]), path: z.string().min(1).max(1000), data: z.string() }),
    ),
    /** What the log calls the folder of those files, and that of the repository, for this one's to stand there instead. */
    named: z.object({ files: z.string().min(1), tops: z.array(z.string().min(1)).max(4) }),
    /** The one the person chose, if they did. */
    by: z.string().optional(),
    /** The copy that `session/find_copy` named, and what was said to it. */
    copy: z.string().min(1),
    near,
    into,
    /** For `back`: the chat that `session/find_copy` named. */
    chat: sessionId.optional(),
    /** The move by which that one was named. */
    known: move.optional(),
    /**
     * The other chats that it was, for it to go back to them from there too. `seq`: the last entry of the log they know
     * of, and for `back` how many of those in `log` they do. `head`: the last commit they have.
     */
    twins: z
      .array(
        z.object({ chat: sessionId, move, seq, head: commit, computer: device.optional(), env: envHashes.optional() }),
      )
      .max(50),
    /**
     * What is in files such as `.env`, in base64. Without `data` one stays where it was. `over`: the hash of the one that
     * it replaces there, at the person's word. If that is another one by now nothing is laid out. `was`: how both were when
     * they were the same last.
     */
    env: z
      .array(
        z.object({
          path: envPath,
          hash: z.string().max(64),
          data: z.string().max(400_000).optional(),
          over: z.string().max(64).optional(),
          was: z.string().max(64).optional(),
        }),
      )
      .max(50),
    install: z.boolean().optional(),
    /** What stays where it was, in words, for the person and the agent to know. */
    left: z.array(z.string().max(5000)).max(300),
    /** The last commit it goes on from, and the tree that has what was not committed too. */
    state: z.object({ head: commit, tree: commit }),
    /** Where the chat works in the repository. */
    within: z.string().max(4000),
    /** A bundle of Git's, in base64, and what it calls its last commit, which has what was not committed. */
    bundle: z.string(),
    ref: z.string().regex(/^refs\/veynode\/[0-9a-f-]{36}$/),
  }),
  /** Whether that chat has arrived, when the connection was lost before the answer. Waits while it is being laid out. */
  "session/taken": z.object({ move }),
  /**
   * Stops the turn, so that the agent reads at once what waits in `SessionState.queue`: also when none runs. `stay`: it
   * only stops, and what waits stays there.
   */
  "session/cancel": z.object({ sessionId, stay: z.literal(true).optional() }),
  /** After an `error` in the log that says its `failure`: asks for the same again, or to go on with what was begun. */
  "session/retry": z.object({ sessionId }),
  /** After a `failure` that says when its limit resets: whether the session does that by itself then. */
  "session/go_on": z.object({ sessionId, on: z.boolean() }),
  /** Ends one of `SessionState.tasks`. */
  "session/stop_task": z.object({ sessionId, taskId: z.string() }),
  /**
   * More of one of `SessionState.tasks` or `endedTasks`, by its id, or of a workflow by the call that started it. With
   * `agent`, of that agent of the workflow. Empty once the computer no longer knows it.
   */
  "session/task_detail": z.object({ sessionId, id: z.string(), agent: z.number().int().optional() }),
  /** What the person does with `SessionState.goal`. Only one that `canPause` is paused. */
  "session/goal": z.object({ sessionId, action: z.enum(["pause", "resume", "clear"]) }),
  /** All of `Session.folders`. The agent knows of them once it rests. */
  "session/folders": z.object({ sessionId, folders }),
  /** The person has looked at `SessionState.endedTasks`. */
  "session/see_tasks": z.object({ sessionId }),
  "session/answer": z.object({ sessionId, requestId: z.string(), answer }),
  /** Takes back one of `SessionState.allowed`: the next time the person is asked again. */
  "session/disallow": z.object({ sessionId, id: z.string() }),
  /** Starts the command of a `takeover`, as soon as a page shows its terminal. An error says why it does not. */
  "session/run": z.object({ sessionId, requestId: z.string() }),
  /** What a `secret` in the log asks for. It goes to its place there and nowhere else. An error says why it did not. */
  "session/secret": z.object({
    sessionId,
    requestId: z.string(),
    secret: z
      .string()
      .min(1)
      .max(4000)
      .regex(/^\P{Cc}+$/u, "It has to be one line"),
  }),
  "session/configure": z.object({ sessionId, configId: z.string(), value: setting }),
  /**
   * Another agent goes on with the session, which has no turn then. It hears what it has not seen of the conversation
   * with the next prompt. One without an agent gets its first, and keeps its tabs: its own terminal is the first of them
   * then. Since `EMPTY_SESSIONS_SINCE`.
   */
  "session/agent": z.object({ sessionId, agent: z.string() }),
  /**
   * One with nothing in it yet, in the list at once: see `Session.onlyTabs`. Without `cwd` in a folder of its own.
   * `title` and `icon` since `NAMED_SPACES_SINCE`.
   */
  "session/open_empty": z.object({
    cwd: z.string().optional(),
    title: z.string().trim().min(1).max(200).optional(),
    icon: chosenIcon.optional(),
  }),
  /** From then on it keeps this title, whatever its agent would call it. */
  "session/rename": z.object({ sessionId, title: z.string().trim().min(1).max(200) }),
  /** What its agent would call it now, by what was said in it. It changes nothing, and takes some seconds. */
  "session/suggest_title": z.object({ sessionId }),
  /**
   * Puts a chat away, or takes it back. Nothing in it is lost or stopped, but one that works or waits for the person
   * cannot be put away, and one that begins to is back by itself.
   */
  "session/archive": z.object({ sessionId, archived: z.boolean() }),
  /** Keeps it at the top of the list, or lets it go back to its folder there. */
  "session/pin": z.object({ sessionId, pinned: z.boolean() }),
  /** Null: the usual one again. */
  "session/icon": z.object({ sessionId, icon: chosenIcon.nullable() }),
  /** What fills the context now. The agent works it out, so this takes a second. */
  "session/context": z.object({ sessionId }),
  /**
   * What is left of the account its agent runs on. The agent asks its maker, so this takes a second. `wake`: it is
   * started for that when it does not run.
   */
  "session/quota": z.object({ sessionId, wake: z.boolean() }),
  /**
   * The sessions an agent has that Veynode does not, the last used first, as many as `limit`. `query`: words in the title
   * or the folder. The first time the agent has to start, so this takes a second.
   */
  "history/list": z.object({ agent: z.string(), query: z.string().max(200), limit: z.number().int().min(1).max(5000) }),
  /** Makes one of them a session here, with what was said in it. It goes on where it was. */
  "history/import": z.object({ agent: z.string(), id: z.string().min(1) }),
  /** Forgets Veynode's copy. What the agent keeps itself stays. */
  "session/remove": z.object({ sessionId }),
  /**
   * Adds a tab, or goes to the one of its kind where there can be only one. Each terminal, side chat and blank tab is a
   * new one. `instead`: the blank tab it takes the place of. `prompt`: the first one of the side chat. Global only
   * takes what is of use without a chat: a web page, a terminal, the desktop, an App.
   */
  "bench/open": z.discriminatedUnion("kind", [
    z.object({ sessionId, kind: z.literal("blank") }),
    z.object({ sessionId, kind: z.literal("own"), app: z.enum(OWN_APPS), instead }),
    z.object({ sessionId, kind: z.literal("details"), instead }),
    z.object({ sessionId, kind: z.literal("plan"), instead }),
    z.object({ sessionId, kind: z.literal("files"), instead }),
    /** See `BenchTab`. The same `chat`, `call` and `agent` leads to the tab that is there. Since `SUBAGENT_TABS_SINCE`. */
    z.object({
      sessionId,
      kind: z.literal("subagent"),
      call: toolCallId,
      agent: agentNumber.optional(),
      chat: sessionId.optional(),
      title: z.string().max(500),
      instead,
    }),
    /** Only its tab: what is in it comes with `desktop/open`. */
    z.object({ sessionId, kind: z.literal("desktop"), instead }),
    /** The screen of another computer, beside a chat. */
    z.object({ sessionId, kind: z.literal("screen"), of: sessionId, name: z.string().max(200), instead }),
    /** See `BenchTab`. The page has opened `tab` on that computer before. Since `FAR_TABS_SINCE`. */
    z.object({
      sessionId,
      kind: z.literal("far"),
      of: sessionId,
      name: z.string().max(200),
      is: z.enum(["terminal", "web"]),
      tab: z.string().min(1).max(200),
      instead,
    }),
    /**
     * `chosen`: the person found it in a `disk` tab, so it is read wherever it is. Since `BROWSES_SINCE`. `preview`: it
     * comes into the one tab of files that are only looked at, unless it has a tab. Asked for without, that tab is the
     * file's own from then on. Since `PREVIEWS_SINCE`.
     */
    z.object({
      sessionId,
      kind: z.literal("file"),
      path: z.string().min(1),
      chosen: z.boolean().optional(),
      preview: z.boolean().optional(),
      instead,
    }),
    z.object({ sessionId, kind: z.literal("disk"), path: diskPath, of: device.optional(), instead }),
    /**
     * Each is a new one, but not for a page that has a tab. Without `url` the person says it there. `engine`: as the tab
     * has it that this one was opened from.
     */
    z.object({
      sessionId,
      kind: z.literal("web"),
      url: webAddress.optional(),
      engine: z.string().max(100).optional(),
      instead,
    }),
    /** `chat`: the `full` one beside this session that brought it. */
    z.object({ sessionId, kind: z.literal("app"), appId, chat: sessionId.optional() }),
    /**
     * One of a server's `entries`: its tool is called, without arguments, and the tab is there when that is done. With
     * `file`, a path, one of its `opens`: that App is given the file, and takes the place of one that shows it already.
     * `of`: the server is on that other computer, which gets no files. Only with one since `SERVERS_ELSEWHERE_SINCE`.
     */
    z.object({
      sessionId,
      kind: z.literal("entry"),
      server: serverName,
      of: sessionId.optional(),
      tool: z.string().min(1),
      file: z.string().min(1).optional(),
      instead,
    }),
    /**
     * `for`: what lets Veynode's own browser start, or installs what it lacks, stands behind the prompt, for the person
     * to run. `signsInTo`: the own program of that agent signs in there at once, as a `Failure` says it can. `start`:
     * where it begins and what is started in it, as with `terminal/create`. Since `TERMINAL_TABS_SINCE`.
     */
    z.object({
      sessionId,
      kind: z.literal("terminal"),
      instead,
      for: z.literal("browser").optional(),
      signsInTo: z.string().optional(),
      start: terminalStart.optional(),
    }),
    /**
     * A side chat, which begins with `prompt`. With `agent` one more chat of the session, for that agent, and with `chat`
     * one of those whose tab was closed. Both since `MORE_CHATS_SINCE`.
     */
    z.object({
      sessionId,
      kind: z.literal("chat"),
      instead,
      prompt: prompt.optional(),
      agent: z.string().optional(),
      chat: sessionId.optional(),
    }),
  ]),
  "bench/close": z.object({ sessionId, tabIds: z.array(z.string()).min(1) }),
  /** `to`: its place among the tabs once it is there. `all`: also among those that are `newer`, which older pages do not see. */
  "bench/move": z.object({
    sessionId,
    tabId: z.string(),
    to: z.number().int().min(0),
    all: z.literal(true).optional(),
  }),
  /** The tabs beside a session. Unlike `session/open` it does not count as looking at the session. */
  "bench/list": z.object({ sessionId }),
  /** The person has gone to a tab that is `byAgent`: it is `seen` from now on. */
  "bench/keep": z.object({ sessionId, tabId: z.string() }),
  /** The tab that was closed last comes back to its place, or the one with this id. */
  "bench/reopen": z.object({ sessionId, tabId: z.string().optional() }),
  /** A `disk` tab shows another folder now, maybe one of another computer. */
  "bench/go": z.object({ sessionId, tabId: z.string(), path: diskPath, of: device.optional() }),
  /** Takes a tab to another session, or to Global or from there, with what runs in it. Only one that `canSend`. */
  "bench/send": z.object({ sessionId, tabId: z.string(), to: sessionId }),
  /**
   * A session that is a terminal, in the list from the start. On the page New the person chooses
   * between this and a tab of Global (`start` of `bench/open`).
   */
  "terminal/create": terminalStart,
  /** Which Linux systems a Windows computer has in WSL. */
  "terminal/wsl": z.object({}),
  /**
   * What the terminal in a tab prints, on a channel with a number this page has not used on this connection. `after`:
   * the position up to which it has it (0: nothing). The shell starts when its terminal is opened first, this large.
   */
  "terminal/open": z.object({ sessionId, tabId: z.string(), channel, after: z.number().min(0), ...grid }),
  /** The page has another place for it now. The terminal itself is as large as where it was typed in last. */
  "terminal/resize": z.object({ channel, ...grid }),
  /** Runs what installs the agent, in the terminal that is there for that (`installs` of the session). */
  "terminal/install": z.object({ sessionId }),
  /** Another shell, where one has ended. */
  "terminal/restart": z.object({ sessionId, tabId: z.string() }),
  /** The last lines of a terminal in a tab, as text. It starts no shell, and the terminal stays as large as it is. */
  "terminal/look": z.object({ sessionId, tabId: z.string() }),
  /**
   * The screen of this computer on a channel, in the messages of screen-relay (its PROTOCOL.md, "Messages"). `control`:
   * the page's mouse and keys count, and no other page's do from then on. After a stream has ended by itself the page asks
   * for the next one on the same channel, which does not take the control from a page that has it by then: that is
   * `desktop_closed` with `taken`.
   */
  "desktop/open": z.object({
    channel,
    control: z.boolean(),
    /**
     * The person has not asked for the control: it comes back to the page after it only watched, as while an agent worked.
     * Then too it stays with a page that has it. Without `control` it is a small window, for which fewer pictures do.
     */
    comesBack: z.boolean().optional(),
    /** How this page can play what that computer plays. Without it no sound comes. */
    sound: z.enum(["opus", "pcm"]).optional(),
    /** Which of its displays, for who controls it. Without it the one that is shown already, or else the main one. */
    display: z.string().optional(),
    /**
     * A session, for a page that only watches its agent: while that is at one window, that window alone is shown, also
     * where others cover it. From one of the two it goes to the other by ending the stream, with `desktop_closed`.
     */
    agent: sessionId.optional(),
  }),
  /** The clipboard of that computer, for the page that controls it: puts this there, or gives the text it has. */
  "desktop/clipboard": z.object({ channel, text: z.string().max(LONGEST_COPY).optional() }),
  /**
   * Has files follow the pointer on that screen, as if somebody there dragged them, for the page that controls it: its apps
   * show where they would go. `paths` are of that computer, and with `copies` they are not moved. `names` are files of
   * another one. Only where `desktop/open` says `files`. It answers whether they do.
   */
  "desktop/carry": z.object({
    channel,
    files: dragged,
    at: part,
  }),
  /**
   * Lets them go, or gives them up without `at`. `copy`: what gets those of another computer, as in `disk/copy`, to the
   * folder that the app there names.
   */
  "desktop/let_go": z.object({
    channel,
    at: part.optional(),
    copy: fetched.optional(),
  }),
  /** The files the page drags on that screen, which it goes on dragging by itself: there they are let go of. */
  "desktop/take": z.object({ channel, at: part }),
  /** The windows on the screen there, the one in front first. */
  "desktop/windows": z.object({}),
  /** A picture of one of them by itself, also where others cover it. */
  "desktop/capture": z.object({ window: z.string().min(1).max(200) }),
  /** What the main display shows now, small, for who does not show that screen. */
  "desktop/picture": z.object({}),
  /** The apps there, those that are open first. None where Veynode does not know them, as it does on a Mac. */
  "desktop/apps": z.object({}),
  /** The agents that can be given work by name, with their models. Since `NAMES_AGENTS_SINCE`. */
  "agent/named": z.object({}),
  "desktop/app_icon": z.object({ id: z.string().min(1).max(300) }),
  /**
   * Whether the password can be typed on the lock screen of this computer from afar, and with `on` sets that up or takes
   * it away: a Windows asks on its own screen for an administrator. Since `UNLOCK_SINCE`.
   */
  "desktop/unlock": z.object({ on: z.boolean().optional() }),
  /**
   * The page of a tab, on a channel (`WEB`). A tab has one page, and it is where it was opened last: whoever had it
   * before hears `web_closed`. `here`: that page of the web app has it itself, as the window of `vn desktop` can. Then
   * the channel is only for that. It is which one it is there, as `WindowBridge` counts them, so that an agent can look
   * at it too. `wanted`: it is the answer to `web_wanted`, and comes to nothing if the page runs somewhere by now.
   */
  "web/open": z.object({
    ...{ sessionId, tabId: z.string(), channel },
    here: z.number().int().optional(),
    wanted: z.literal(true).optional(),
  }),
  /**
   * The window of `vn desktop` shows this chat, and can have the pages of its agent itself, from their start: it is asked
   * for each with `web_wanted`. Null: it shows none now.
   */
  "web/host": z.object({ sessionId: sessionId.nullable() }),
  /**
   * Only looks at the page of a tab, on a channel: `WEB.picture`, no larger than this, `Veynode.sight` and
   * `Veynode.pointer`. Whoever has the page keeps it, and so does the page its size. There each picture is confirmed with
   * `Veynode.drawn`. It fails where no page runs for the tab, and `web_closed` says that it does not any more. `form`: a
   * video (`WEB.frame`) will do too, where nobody else has one of that page. Until it comes there are pictures.
   */
  "web/watch": z.object({
    ...{ sessionId, tabId: z.string(), channel },
    ...{ width: z.number().int().min(1).max(4000), height: z.number().int().min(1).max(4000) },
    form: z.literal("video").optional(),
  }),
  /** Where the page of a tab is now, by who shows it. */
  "web/moved": z.object({ sessionId, tabId: z.string(), url: webAddress, title: z.string().max(500) }),
  /** What size the person has chosen for it, for who shows it next. Without one it is as large as there is room. */
  "web/size": z.object({
    ...{ sessionId, tabId: z.string() },
    size: z.object({ width: z.number().int().min(1), height: z.number().int().min(1), mobile: z.boolean() }).optional(),
  }),
  /** The icon that this page has now, by who shows it. Null: it has none. Until this comes a page of another site has none. */
  "web/icon": z.object({
    ...{ sessionId, tabId: z.string() },
    icon: z
      .object({
        png: z
          .string()
          .max(MOST_ICON)
          .regex(/^data:image\/png;base64,[\w+/]+=*$/),
        ink: z.enum(["dark", "light"]).optional(),
      })
      .nullable(),
  }),
  /** Gets Veynode's own browser onto that computer. The answer comes when it is there, and `web_engines` till then. */
  "web/install": z.object({}),
  "web/uninstall": z.object({}),
  /** Forgets the cookies, sign-ins and files of all pages in all of its browsers. */
  "web/clear": z.object({}),
  /** The sites that may know who the person is, in Veynode's own browser. */
  "web/sites": z.object({}),
  /** Forgets the cookies, the sign-in and the files of one of them. */
  "web/sign_out": z.object({ site: z.string().min(1).max(300) }),
  /** Connects with the person's own browser, which asks them there, or ends that. For the one chosen in the settings. */
  "web/link": z.object({ on: z.boolean() }),
  /** Opens the window of `vn desktop`. `notice`: what was pressed outside of it, and is to be shown. */
  "window/open": z.object({ notice: notice.optional() }),
  /** Puts Veynode with the apps of the person at this computer, or takes it away there: only when they want it. */
  "window/place": z.object({ on: z.boolean() }),
  /** So many bytes more are dealt with. The node sends only a little ahead of this. */
  "channel/ack": z.object({ channel, bytes: z.number().int().min(1) }),
  "channel/close": z.object({ channel }),
  /** The page of an App in a session. */
  "app/open": z.object({ sessionId, appId }),
  /**
   * The App calls a tool of its own server. One that may change something asks the person first, in the conversation,
   * unless it is only for the App and no agent has it; in an App that comes with Veynode their press is enough.
   * `pressed`: the person has just pressed something in the App. Without that it acts by itself, and does not ask
   * again for what was declined. `unasked`: it runs in the conversation, and nobody has touched it yet. What needs a
   * question is then refused, and the person is not asked. `starting`: its page has loaded, also again, and has no answer
   * of this tool yet. When it asks for just what the agent's call brought, it gets that, and nothing runs.
   */
  "app/call": z.object({
    sessionId,
    appId,
    tool: z.string(),
    arguments: z.record(z.string(), z.unknown()),
    pressed: z.boolean(),
    unasked: z.boolean().optional(),
    starting: z.boolean().optional(),
  }),
  /** The App reads a resource of its own server. */
  "app/read": z.object({ sessionId, appId, uri: z.string() }),
  /**
   * The App saves the file it was opened for, under the address it got for it. `version`: what `app/read` said of the
   * file in `_meta["veynode/version"]`. Another one is there by now: nothing is written. Since 150.
   */
  "app/write": z.object({
    sessionId,
    appId,
    uri: z.string().max(4000),
    version: z.string().max(200),
    content: z.union([z.object({ text: z.string() }), z.object({ blob: z.base64() })]),
  }),
  /**
   * The person gives the chat a file that the App names with a `file:` address. Only a video or a sound that was written
   * on this computer since the App came to the chat. Pages may read it from then on. Since 125.
   */
  "app/file": z.object({ sessionId, appId, uri: z.string().max(4000) }),
  /**
   * What the agent gets to know with the next prompt, in place of what this App said before. Null: nothing. Not
   * `pressed`: nobody has pressed anything in this copy of the App since it loaded, so what the person did in another one
   * stays. Without `pressed` it is not the App that says it: the person took the note away in the composer, and the App
   * goes on as before.
   */
  "app/note": z.object({
    sessionId,
    appId,
    text: z.string().max(100_000).nullable(),
    pressed: z.boolean().optional(),
  }),
  /**
   * The tools that an App has in itself in this page, for the agent: `app_call` asks for one. None: it has ended here.
   * The page where the person used it last says it last, and is the one that is asked.
   */
  "app/tools": z.object({
    sessionId,
    appId,
    tools: z
      .array(
        z.object({
          name: z.string().min(1).max(200),
          title: z.string().optional(),
          description: z.string().optional(),
          inputSchema: z.record(z.string(), z.unknown()),
          reads: z.boolean().optional(),
        }),
      )
      .max(MOST_APP_TOOLS),
  }),
  /** What came of an `app_call`: a result as MCP has it, or why there is none. */
  "app/answer": z.object({
    sessionId,
    call: z.string(),
    result: z.record(z.string(), z.unknown()).optional(),
    error: z.string().optional(),
  }),
  /** What the App had kept the last time, on whichever device: `ui/set-view-state` of the spec. Null: nothing. */
  "app/state": z.object({ sessionId, appId }),
  /**
   * Keeps it with the chat, in place of what was there. The last one counts, whichever device it comes from. No agent and no
   * MCP server gets it: it may have what the person has not sent.
   */
  "app/keep_state": z.object({
    sessionId,
    appId,
    state: z
      .record(z.string(), z.unknown())
      .nullable()
      .refine((state) => viewStateSize(state) <= MOST_VIEW_STATE, "This is too much for an App to keep"),
  }),
  /**
   * Goes into `config.json`. What is not named stays. `icon`, `name`: null for the usual one. Without `git` its tab goes
   * from every session.
   */
  "config/set": settings
    .extend({
      terminal: terminalConfig.partial(),
      editor: editorConfig.partial(),
      web: webConfig.partial(),
      icon: chosenIcon.nullable(),
      name: computerName.nullable(),
    })
    .partial(),
  /**
   * Has a page at `localhost` on another computer of the account at `localhost` on this one too, for a browser here, and
   * answers with its address. It ends by itself. Only for who may sit at this computer. Since 127.
   */
  "localhost/open": z.object({ computer: z.string(), url: z.string().max(MOST_ADDRESS), sessionId }),
  "localhost/close": z.object({ id: z.string() }),
  /**
   * From another node, which then lets a browser there at this port of `localhost` here. After the answer its stream has
   * nothing else on it (`apps/node/src/server/tunnel.ts`).
   */
  "localhost/give": z.object({ port: z.number().int().min(1).max(65_535) }),
  /** How this computer reaches another one of the account now. `id`: that of `Computer`. */
  "computer/route": z.object({ id: z.string() }),
  /** What is still missing before an agent can use this computer's apps. */
  "computer_use/status": z.object({}),
  /** Opens the page of the system's settings where the person gives this permission, on that computer. */
  "computer_use/settings": z.object({ permission: z.enum(COMPUTER_PERMISSIONS) }),
  /**
   * Replaces the program that holds those permissions by the newer one. The person has to allow it again, so only for a
   * page on that computer itself.
   */
  "computer_use/upgrade": z.object({}),
  /** Whether a page can speak into this computer, where that needs a driver for sound. */
  "microphone/status": z.object({}),
  /**
   * Installs that driver from its maker, has the system load it, or removes it. Answered once the person has confirmed it
   * to the system, on that computer.
   */
  "microphone/change": z.object({ step: z.enum(["install", "load", "remove"]) }),
  /** Opens the page of the system's settings where the person chooses the speakers, on that computer. */
  "microphone/settings": z.object({}),
  /** The person's own themes for files, as VS Code has them, in the folder `themes` beside `config.json`. Since 136. */
  "editor/themes": z.object({}),
  "editor/theme": z.object({ name: z.string().min(1).max(200) }),
  /** The editors that are installed on that computer. */
  "editor/programs": z.object({}),
  /** Opens a file or a folder in one of them, on that computer. */
  "editor/open": z.object({ id: z.string().min(1).max(40), path: diskPath }),
  /** Whether macOS lets the agents and terminals of this computer at every file. */
  "disk/status": z.object({}),
  /**
   * Opens the page of the system's settings where the person allows that, on that computer. `only`: the one where they
   * allow single folders.
   */
  "disk/settings": z.object({ only: z.literal("folders").optional() }),
  /** Starts Veynode there again, which only then has what the person allowed. Agents and terminals go on. */
  "disk/restart": z.object({}),
  /** Ends the turn of that agent, or of all that use the computer. They have to ask again before the next time. */
  "computer_use/stop": z.object({ sessionId: sessionId.optional() }),
  /**
   * An agent on another computer uses the apps of this one, with one of the computer_* tools its node gives it. `at`: what
   * this computer is called there, for the questions to the person. `allowed`: what they allowed, by the ids of
   * `ScreenAnswer.needs`. `held`: why the agent has to leave every screen alone now, for something on its own computer.
   */
  "computer_use/run": z.object({
    sessionId,
    at: z.string().min(1).max(200),
    /** `id`, `icon`: of the agent, for the mark at its pointer. */
    pointer: z.object({
      name: z.string().max(100),
      color: z.string().max(32).optional(),
      id: z.string().max(200).optional(),
      icon: z.string().max(200_000).optional(),
    }),
    tool: z.string(),
    args: z.record(z.string(), z.unknown()),
    allowed: z.array(z.string()),
    held: z.string().optional(),
  }),
  /** The turn of that agent is over, and another one may use what it did. `stopped`: the person ended it, so what still runs is given up. */
  "computer_use/release": z.object({ sessionId, stopped: z.boolean() }),
  /** The MCP Apps there are to install, from the list of the Marketplace. */
  "store/apps": z.object({}),
  /** What one of them looks like, as a data URL. Null: it has none, or it cannot be reached. */
  "store/picture": z.object({ id: z.string() }),
  "server/add": z.object({ name: serverName, config: serverConfig }),
  /** All of what it is now. Its name stays: chats know its Apps by it. */
  "server/edit": z.object({ name: serverName, config: changedConfig }),
  "server/remove": z.object({ name: serverName }),
  /** Off, it does not run, and no agent gets it. */
  "server/switch": z.object({ name: serverName, on: z.boolean() }),
  /**
   * Whether the agents on the person's other computers may use it too. `id`: of the server that is meant, as the node
   * said it. When another one has its name by now, nothing changes.
   */
  "server/share": z.object({ name: serverName, on: z.boolean(), id: z.string().nullable().optional() }),
  /** `client`: what the person made at a service that takes no app it does not know. */
  "server/sign_in": signIn,
  /**
   * The same from anywhere: the page opens in a tab of Global there, as the service sends the browser back to an address
   * of that computer. Only the tab has the page's address. One that is still being signed in to has its tab already.
   */
  "server/sign_in_tab": signIn,
  /** Connects again, and reads its tools again. */
  "server/connect": z.object({ name: serverName }),
  /** Which version it is, of one that `npx` starts. It takes a moment, as npm is asked. */
  "server/version": z.object({ name: serverName }),
  /** Starts it anew, with the newest version. It answers when that runs. */
  "server/update": z.object({ name: serverName }),
  /** Gets the newest version of one of Veynode's own Apps. It answers when that is there. */
  "own_app/update": z.object({ app: z.enum(OWN_APPS) }),
  /** Its own icon, or the logo of the service behind its address, as a data URL. Null: it has none. */
  "server/logo": z.object({ name: serverName }),
  /** One of its Apps is in front of the person: it is not to rest yet. Asked now and then. `of`: as in `bench/open`. */
  "server/stay": z.object({ name: serverName, of: sessionId.optional() }),
  /**
   * From here on a node asks for a session of its own computer. What its `agent` wants is refused unless the server is
   * shared; the `person` may do here what they may on a page of this computer.
   */
  "server/tools": z.object(forServer),
  /** The page behind a `ui://` address, and a resource. */
  "server/view": z.object({ ...forServer, uri: z.string() }),
  "server/read": z.object({ ...forServer, uri: z.string() }),
  /**
   * An agent's keeps the server from resting until `server/let_go`, and the computer awake until `server/rest`. `call`:
   * how `server/cancel` names it. `id`: which server was meant, as another one may have its name by now.
   */
  "server/call": z.object({
    ...forServer,
    id: z.string().max(100).optional(),
    tool: z.string(),
    arguments: z.record(z.string(), z.unknown()),
    call,
  }),
  /** Nobody waits for that call any more: the server is told to give it up. */
  "server/cancel": z.object({ call }),
  /** The work of that session's agent is over. It goes on having what a server keeps for it. */
  "server/rest": z.object({ sessionId }),
  /** The agent of that session has ended. */
  "server/let_go": z.object({ sessionId }),
  /**
   * These four are for the agent of a chat on another computer, `sessionId`, in terminals of its own here: tabs of Global
   * with its `chat`. Refused unless the person has `Config.remoteCommands` on. `folder`: from their home folder. All
   * since `COMMANDS_SINCE`.
   */
  "command/start": z.object({
    sessionId,
    command: z.string().min(1).max(4000),
    folder: z.string().max(1000).optional(),
  }),
  /**
   * Waits until it is over or wants something, for `ms` at most. `text`, with Return after it, and `key` are typed first.
   * `call`: how `command/cancel` names it.
   */
  "command/use": z.object({
    sessionId,
    terminal: z.string().min(1).max(100),
    text: z.string().max(4000).optional(),
    key: commandKey.optional(),
    ms: z.number().int().min(0).max(60_000),
    call,
  }),
  /** The person has stopped the agent while it waited: the command gets a Ctrl+C. */
  "command/cancel": z.object({ call }),
  /** The tab beside the chat was closed: the terminal goes, with what runs in it. */
  "command/end": z.object({ sessionId, terminal: z.string().min(1).max(100) }),
  /**
   * These four are for the agent of a chat on another computer, `sessionId`, which gives work to a chat of its own here.
   * The first two are refused unless the person has `Config.remoteCommands` on: an agent here can run commands. `from`:
   * that chat in words. `agent`: an id. `folder`: from the home folder, without it none. `call`: the same when it is
   * asked again after the line broke, and then it is not done twice. All since `COMMANDS_SINCE`.
   */
  "chat/begin": z.object({
    ...{ sessionId, from: z.string().max(300), call },
    agent: z.string().min(1).max(100),
    folder: z.string().max(4000).optional(),
    message: z.string().min(1).max(20_000),
    title: z.string().min(1).max(200),
    model: z.string().max(100).optional(),
    changes: z.enum(["never", "ask", "allowed"]).optional(),
  }),
  /** Only to one that it has begun, as the two after it. */
  "chat/send": z.object({
    ...{ sessionId, from: z.string().max(300), call },
    chat: z.string().min(1).max(100),
    message: z.string().min(1).max(20_000),
  }),
  /** Waits until all its work is done, for `ms` at most. */
  "chat/outcome": z.object({
    sessionId,
    chat: z.string().min(1).max(100),
    ms: z.number().int().min(0).max(300_000),
  }),
  /** The person has stopped that agent, and so what works for it. Not once they have written in it themselves. */
  "chat/stop": z.object({ sessionId, chat: z.string().min(1).max(100) }),
  /** The account this computer is signed in to, or null. */
  "account/read": z.object({}),
  /** Makes an account. After `verify` the person opens the link in a mail, and `account/verified` asks if they did. */
  "account/sign_up": z.object({ email: accountEmail, password, gateway }),
  "account/sign_in": z.object({ email: accountEmail, password, gateway }),
  /** Signs in who has opened that link by now. Null: not yet. */
  "account/verified": z.object({}),
  /** Opens the root key after `key-lost`, or makes a new one: then each other device has to sign in again. */
  "account/recover": z.object({ code: z.string().max(100) }),
  "account/start_over": z.object({}),
  /** Mails a link to choose a new password, on a page of the gateway, which asks no computer for it. */
  "account/forgot": z.object({ email: accountEmail, gateway }),
  /** A code that signs one more computer in, for ten minutes. `code`: all that follows `vn login`. */
  "account/login_code": z.object({}),
  /**
   * The same for a computer that is to be only controlled: the others can use it, and it none of them. An own request, as
   * a node that does not know of it must not answer with a code that gives the whole account away.
   */
  "account/controlled_code": z.object({}),
  /** What a phone scans to be let in, for ten minutes, and then whether one has scanned it: null until then. */
  "account/show_scan": z.object({}),
  "account/scanned": z.object({ key: z.string() }),
  /** Lets in the phone that asked with this key, once the person has said yes. */
  "account/let_in": z.object({ key: z.string() }),
  /**
   * Has the person sign in on a page of the gateway, in their browser, and then whether they have let this computer in
   * there: null until then. With what that answers, `account/join` signs in, once they have said yes here too.
   */
  "account/ask_page": z.object({ gateway }),
  "account/page_answer": z.object({ key: z.string() }),
  /** Whose account a login code is of, and then signing in with it. */
  "account/peek": z.object({ code: loginCode, gateway }),
  "account/join": z.object({ code: loginCode, gateway }),
  /** `others`: sign the other browsers out. */
  "account/change_password": z.object({ current: password, password, others: z.boolean() }),
  /** Without the one before, on a computer that has the root key. Every other device is signed out. */
  "account/set_password": z.object({ password }),
  /** Takes the place of the last one. Not without `password`, which pages up to 0.2.0-beta.27 do not send. */
  "account/recovery_code": z.object({ password: password.optional() }),
  /** A new recovery code takes the place of the password, until the person sets another one. */
  "account/password_off": z.object({ password }),
  "account/remove_device": z.object({ id: z.string() }),
  /** One is added only by a page of the gateway: a passkey belongs to an address. */
  "account/remove_passkey": z.object({ id: z.string() }),
  /** Which are connected to the account. One is connected only by a page of the gateway, as it leads back there. */
  "account/providers": z.object({}),
  "account/disconnect": z.object({ provider }),
  "account/sign_out": z.object({}),
  "account/delete": z.object({ password }),
  /**
   * A file as it is on that computer now: one in the session's folder, or one its agent wrote elsewhere. `known`: the
   * version the page has. The answer then waits until there is another, or for a while. `within`: for one that is
   * shown without a press: a copy no larger than that, in px, if that is less to send. Of one that moves and is much to
   * send it stands still, and one that is too large, or that the node cannot read, is `other`.
   */
  "file/read": z.object({
    sessionId,
    path: z.string().min(1),
    known: z.string().optional(),
    within,
  }),
  /**
   * The next part of such a file, whatever is in it, on `channel`, just before the answer. An error once it is not that `version`.
   * `grown`: it may have become longer since, as a log does, and what comes is what it was then. Since 66.
   */
  "file/part": z.object({
    sessionId,
    path: z.string().min(1),
    version: z.string(),
    from: z.number().int().min(0),
    grown: z.boolean().optional(),
    channel,
  }),
  /**
   * Puts a text in the place of all that is in such a file, if that still is the `version` the person began with; "missing"
   * for one that is gone. Any that `file/read` reads there. Lines end with `\n`, and in the
   * file as they did there. Since 101.
   */
  "file/write": z.object({ sessionId, path: z.string().min(1), text: z.string(), version: z.string() }),
  /**
   * What is in some folders of the session's folder now. They are named from there, with `/`; empty: that folder itself.
   * `known`: the version the page has of these, as above.
   */
  "file/list": z.object({ sessionId, folders: z.array(z.string()).min(1), known: z.string().optional() }),
  /** The files in the session's folder with all of these words in their path, the best first. Not those Git ignores. */
  "file/find": z.object({ sessionId, text: z.string().trim().min(1) }),
  /**
   * Where a file is that the agent named, from the root on: it may have written its name alone, or a path from another
   * folder it works in. Null: nowhere.
   */
  "file/where": z.object({ sessionId, path: z.string().min(1).max(4000) }),
  /**
   * The files of the whole computer, for the person: no agent has these. All paths are from the root on. They may do there
   * what they may in a terminal, so nothing but the system's own rights keeps them from anything.
   */
  "disk/places": z.object({ known: z.string().optional() }),
  /** `known`: the version the page has. The answer then waits until there is another, or for a while. */
  "disk/list": z.object({ path: diskPath, known: z.string().optional() }),
  /** Files and folders in the home folder with all of these words in their name. `again`: after one that `goesOn`. */
  "disk/find": z.object({ text: z.string().trim().min(1).max(200), again: z.boolean().optional() }),
  /** What is in a file, as with `file/read`. Of one that no page can show, only its type and size. */
  "disk/look": z.object({ path: diskPath, within }),
  "disk/about": z.object({ path: diskPath }),
  /** The apps of that computer that open this, the usual one first. */
  "disk/apps": z.object({ path: diskPath }),
  /** Opens it there, as a double click does. With `app`, one of `disk/apps`, in that one. */
  "disk/open": z.object({ path: diskPath, app: z.string().min(1).max(1000).optional() }),
  /** Packs these, which are in one folder, into a zip file beside them. */
  "disk/compress": z.object({ paths: diskPaths }),
  /** Unpacks a zip or tar file beside it. */
  "disk/extract": z.object({ path: diskPath }),
  "disk/rename": z.object({ path: diskPath, name: z.string().trim().min(1).max(255) }),
  "disk/trash": z.object({ id: z.string().min(1).max(100), paths: diskPaths }),
  /** Brings back what is in the Trash by this `id`: of a `disk/trash`, or what a move or a copy has replaced. */
  "disk/put_back": z.object({ id: z.string().min(1).max(100) }),
  /** What is in the Trash of this computer. */
  "disk/trashed": z.object({}),
  /** Each back to where it was, by the `at` of `disk/trashed`. Where the name is taken there, nothing is done. */
  "disk/restore": z.object({ at: diskPaths }),
  /** Deletes for good what is in the Trash. */
  "disk/empty_trash": z.object({}),
  /**
   * To another folder of this computer. Without `same` nothing is done where a name is there already. To another disk
   * it takes as long as a copy, and is one of the `copies` by this `id` from then on.
   */
  "disk/move": z.object({
    id: z.string().min(1).max(100),
    paths: diskPaths,
    to: diskPath,
    same: z.enum(SAME_NAMES).optional(),
  }),
  /**
   * Has this computer get files, from another one of the account or from itself, into the folder `to`, or for a chat here
   * into the folder with what the person sends in it. It goes on without the page. Until all is there, nothing of it is
   * to be seen by its name. With files that only the page has (`given`), `paths` are their names, and it has to stay.
   */
  "disk/copy": z.object({
    id: z.string().min(1).max(100),
    from: z.union([device, given]).optional(),
    paths: diskPaths,
    to: z.union([z.object({ folder: diskPath }), z.object({ chat: sessionId })]),
    same: z.enum(SAME_NAMES).optional(),
  }),
  "disk/stop": z.object({ id: z.string() }),
  /** The person drags files in the window, and may leave it with them: then this computer is ready sooner. */
  "disk/drag_soon": z.object({}),
  /**
   * The person drags these out of the window, on this computer, and has the button down: from now on they are dragged by
   * the system, to any app. `files` and `copy` are as in `desktop/carry` and `desktop/let_go`. It answers once they are
   * let go. Only for a page on the computer itself, where `hello` says `dragsOut`.
   */
  "disk/drag_out": z.object({ files: dragged, copy: fetched.optional() }),
  /** They are over the window again, which takes them itself if they are let go there, or have left it once more. */
  "disk/drag_back": z.object({ isBack: z.boolean() }),
  /** The page is there again that has the files of this copy, and gives them on this channel now. */
  "disk/give": z.object({ id: z.string(), channel }),
  /** The next two are what one computer asks another for that, and a page for a download. All that is in these. */
  "disk/walk": z.object({ paths: diskPaths }),
  /** Some of a file that is still this `version`, on `channel`, just before the answer. */
  "disk/piece": z.object({
    path: diskPath,
    version: z.string(),
    from: z.number().int().min(0),
    bytes: z.number().int().min(1).max(MOST_PIECE),
    /** Of its resource fork, on a Mac. */
    isFork: z.boolean().optional(),
    channel,
  }),
  /** The folders in a folder; without a path, in the home folder. */
  "folder/list": z.object({ path: z.string().optional() }),
  /** Makes an empty folder in the folder `path`, and answers with it. An error says why it did not. */
  "folder/create": z.object({ path: z.string().min(1), name: z.string().trim().min(1) }),
  /** The Git repository that a folder is in, for `folder/same` on another computer. Null: it is in none. */
  "folder/project": z.object({ path: z.string().min(1) }),
  /** The folder here of a project that another computer has told of. Null: it is not known here. */
  "folder/same": z.object({
    /** Its first commits, by which it is known everywhere, whatever its folder is called. */
    roots: z.array(z.string().regex(/^[0-9a-f]{40,64}$/)).min(1),
    /** Where in it the folder is: empty at its top. */
    within: z.string(),
    /** Where in the home folder the repository is there. Undefined: elsewhere. */
    fromHome: z.string().optional(),
  }),
  /**
   * How the Git repository that a folder is in is now. Null: it is in none. It only looks: nothing is written there, and no
   * server is asked.
   */
  "folder/state": z.object({ path: z.string().min(1) }),
  /** How that is to the state of the same project on other computers, one answer for each. `head`: its own, as it said. */
  "folder/compare": z.object({
    path: z.string().min(1),
    head: commit,
    others: z
      .array(z.object({ head: commit, tree: commit.optional(), commits: z.array(commit).min(1).max(1000) }))
      .max(50),
  }),
  /** What there is to say of a project before it is brought to another computer. Null: the folder is in no repository. */
  "project/about": z.object({ path: z.string().min(1) }),
  /** Where it would come here. `under`: as in `session/set_up`. */
  "project/place": z.object({
    name: z.string().min(1).max(300),
    fromHome: z.string().max(4000).optional(),
    under: z.string().min(1).max(4000).optional(),
  }),
  /**
   * Packs all of a repository into a file, for the computer that gets it with `disk/piece`. The same `id` is the same
   * file, also after a restart, until `project/packed` lets go of it.
   */
  "project/pack": z.object({ id: setupId, path: z.string().min(1).max(4000), changes: z.boolean() }),
  "project/packed": z.object({ id: setupId }),
  /** The files such as `.env` that Git ignores there. */
  "project/env": z.object({ path: z.string().min(1).max(4000) }),
  /**
   * Has a computer get a project for a chat of another one that is to go on there. Asked again and again: it answers with
   * how far it is. `to`: what the person does after it failed, as with `session/setup`.
   */
  "project/set_up": z.object({ id: setupId, ...bringing, to: z.enum(["again", "git"]).optional() }),
  "project/stop": z.object({ id: setupId }),
  /** Null: the usual one again. */
  "folder/icon": z.object({ path: z.string().min(1), icon: chosenIcon.nullable() }),
  /**
   * This browser wants to hear when an agent waits for the person, and with `done` also when one is done. Without `push`
   * it hears it as `notice` on this connection, for as long as that lasts.
   */
  "notices/set": z.object({ done: z.boolean(), push: pushAddress.optional() }),
  "notices/remove": z.object({ endpoint: endpoint.optional() }),
  /**
   * The person used this page so many ms ago, or has left it (null). While they use any, they are told nothing: they see
   * it there. Said again and again, as they may just walk away.
   */
  "notices/attend": z.object({ ago: z.number().min(0).nullable() }),
  /**
   * Whether the system of this computer lets Veynode show notifications, for its window. With `ask` the person is asked,
   * if they were not yet, and the answer may take as long as theirs.
   */
  "notices/allow": z.object({ ask: z.boolean() }),
  /** Shows one there: the window has heard it from another computer. */
  "notices/show": z.object({ notice }),
  /** A task that an agent does at set times. Without `id` it is a new one. Answers with its id. */
  "scheduled/set": z.object({ id: z.string().optional(), task: scheduledConfig }),
  /** Its runs go with it, but for the chats that the person went on with. */
  "scheduled/remove": z.object({ id: z.string() }),
  /** Now, beside its times. */
  "scheduled/run": z.object({ id: z.string() }),
  "scheduled/pause": z.object({ id: z.string(), paused: z.boolean() }),
  /** The person has looked at what came of it. */
  "scheduled/see": z.object({ id: z.string() }),
  /** Takes back what was allowed for all of its runs, by the id of the `Allowance`. */
  "scheduled/forbid": z.object({ id: z.string(), allowance: z.string() }),
  /** All that the agent said last in one of its runs, or null when that is not there any more. */
  "scheduled/result": z.object({ id: z.string(), run: z.string() }),
  /** Looks now whether there is a newer version. It is also looked for every few hours. */
  "update/check": z.object({}),
  /**
   * Changes to the newer version, which ends this connection for some seconds. While this would break into chats it
   * does nothing but say which, until it is asked with `anyway`.
   */
  "update/now": z.object({ anyway: z.boolean() }),
};

export type Method = keyof typeof requestSchemas;
export type Params<M extends Method> = z.infer<(typeof requestSchemas)[M]>;
/** A request with its method and its params matched to each other. */
export type Request = { [M in Method]: { id: number; method: M; params: Params<M> } }[Method];

const envelope = z.object({ id: z.number().int(), method: z.string(), params: z.unknown() });

/** Reads a message from a browser. Whatever is not a request of this version throws, with the id if it had one. */
export function parseRequest(text: string): Request {
  const { id, method, params } = envelope.parse(JSON.parse(text));
  // The page is of a newer version, or of one that asked for it in another way. It shows the person what is said here.
  if (!Object.hasOwn(requestSchemas, method))
    throw new InvalidRequest(
      id,
      `Veynode on that computer is of another version than this page, and cannot do this (${method})`,
    );
  const parsed = requestSchemas[method as Method].safeParse(params);
  if (!parsed.success) {
    // The person reads this too. What is wrong comes first, and then where.
    const wrong = parsed.error.issues.map(({ message, path }) => `${message} (${[method, ...path].join(", ")})`);
    throw new InvalidRequest(id, wrong.join("\n"));
  }
  return { id, method, params: parsed.data } as Request;
}

export class InvalidRequest extends Error {
  constructor(
    readonly id: number,
    message: string,
  ) {
    super(message);
  }
}
