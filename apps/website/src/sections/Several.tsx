import { APP } from "../links";
import { Command } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import {
  CHATGPT_REMOTE,
  CLAUDE_MEMORY,
  CLAUDE_SETTINGS,
  CLAUDE_SKILLS,
  HAND_OFF,
  RC,
  TRANSCRIPTS,
} from "../parts/sources";
import { type Row, Ways } from "../parts/Ways";
import { AcrossPart } from "./Across";

export const SEVERAL_FAQS: readonly FaqItem[] = [
  {
    asks: "Can I use Claude Code on multiple computers?",
    answer:
      "Yes. Install it on each one and sign in there. The chats do not come along by themselves: each stays on the computer where it began.",
  },
  {
    asks: "Does Claude Code sync sessions across devices?",
    answer:
      "Not those that run on your computer: they stay in the .claude folder there. With Remote Control you open such a session from another device, while the first computer is on. Cloud sessions are on Anthropic's servers, and so on all of your devices.",
  },
  {
    asks: "Does Codex sync chats across multiple devices?",
    answer:
      "A local chat stays on its computer. In the ChatGPT app you can open it from another device, or move it with Hand off to a connected computer that has the same Git repository.",
  },
  {
    asks: "Can I go on with a Claude Code session that I began in the terminal?",
    answer:
      "Yes. In Veynode, press New, then Continue an earlier chat, and choose it. From then on you can open it on your other devices too. End it in the terminal first, so that two do not write in it at once.",
  },
  {
    asks: "Can I move a chat to another computer with my uncommitted changes?",
    answer:
      "Yes, with Veynode, if the chat is in a Git repository. Choose Continue on in its menu, and then the computer. Both computers have to be on while it moves. After that the first one can be off.",
  },
  {
    asks: "Can Claude Code and Codex work on different computers at once?",
    answer: "Yes. Each chat has its computer and its agent, and they all go on at the same time.",
  },
  {
    asks: "Do I have to open a port or set up a VPN?",
    answer:
      "Not for Veynode. Each computer connects to the gateway by itself, and the gateway cannot read what it passes on.",
  },
];

const ROWS: Row[] = [
  [
    "How you go on with a chat",
    "You open it from the other computer, or Continue on moves it",
    ["The same, with Remote Control", RC],
    ["The same, or Hand off moves it", HAND_OFF],
    "Its files are copied",
  ],
  [
    "The first computer has to be on",
    "Yes. Not after Continue on",
    ["Yes", RC],
    ["Yes. Not after Hand off", CHATGPT_REMOTE],
    "Not after copying",
  ],
  [
    "The code on the second computer",
    "Only for Continue on: a Git repository. If it is not there yet, it comes along",
    "Not needed",
    ["Only for Hand off: the same Git repository", HAND_OFF],
    "Needed, at best in the same path",
  ],
  ["Agents", "Claude Code, Codex, OpenCode and more, in one list", "Claude Code", "Codex", "Depends on the tool"],
  [
    "Computers",
    "Mac (Apple silicon), Windows 11, Linux",
    "Mac, Windows, Linux",
    ["Mac and Windows, and others over SSH", CHATGPT_REMOTE],
    "Depends on the tool",
  ],
  ["Also from a phone", "Yes", ["Yes", RC], ["Yes", CHATGPT_REMOTE], "No"],
];

/** What it says of the others is from their docs: read them again before it changes. */
export function Several() {
  return (
    <main className="wrap" id="topic">
      <h1>Use Claude Code and Codex on multiple computers</h1>
      <p className="lead">
        You can use both on as many computers as you like, but a chat stays on the one where it began. To continue it on
        another computer or your phone, open it from afar instead of syncing its files. Claude Code and Codex can each
        do that for their own chats. Veynode does it for both, with the chats of all your computers in one list, and it
        can also move a chat to another computer together with your uncommitted changes.
      </p>
      <p className="soft">
        We make Veynode. What we say about the others is from <a href={RC}>Anthropic's</a> and{" "}
        <a href={CHATGPT_REMOTE}>OpenAI's</a> docs, read on 28 and 29 December 2026.
      </p>

      <h2>Four ways to continue a chat on another device</h2>
      <Ways
        label="Four ways to continue a coding agent's chat on another computer"
        names={["Veynode", "Claude Code", "Codex in the ChatGPT app", "Tools that sync files"]}
        rows={ROWS}
      />
      <p className="note">
        If you use only Claude Code, take <a href={RC}>Remote Control</a>. If you use only Codex, take{" "}
        <a href={CHATGPT_REMOTE}>the ChatGPT app</a>. If you use both, or other agents too, take Veynode.
      </p>

      <h2>With Veynode</h2>
      <div className="beside">
        <div>
          <ol>
            <li>
              Make an account at <a href={APP}>app.veynode.com</a>. It is free, for any number of computers.
            </li>
            <li>
              On the first computer, paste the line it shows into a terminal. On Windows, get Veynode from the Microsoft
              Store and sign in there. <a href="/install">Step by step, for all three systems</a>.
            </li>
            <li>
              Do the same on each of the others. <a href="/claude-code-codex-on-server">A server without a desktop</a>{" "}
              works too.
            </li>
            <li>Begin a chat on one computer, and open the same chat on another, or on your phone.</li>
          </ol>
          <p>
            The agent goes on where the code is, with the plan and the sign-ins it has on that computer. What your
            devices say to each other <a href="/privacy">is encrypted from end to end</a>, and you can{" "}
            <a href="/self-hosting">host the gateway between them yourself</a>.
          </p>
        </div>
        <PhonePicture shows="home" says="The chats of three computers in one list, on a phone" />
      </div>

      <h2>Move a chat to another computer</h2>
      <p>For when you want to close the first computer, or go on where the other one has what you need.</p>
      <ol>
        <li>
          In the menu of the chat, choose <b>Continue on</b> and the computer. Both have to be on and online for this.
        </li>
        <li>
          Choose the folder and the agent there, or leave them as they are. If the project is not on that computer yet,
          it comes along.
        </li>
        <li>
          Press <b>Move chat</b>. While the agent is still at work, the button says <b>Move when done</b>, and the chat
          goes by itself after that.
        </li>
      </ol>
      <p>
        The chat goes on there with what was said so far and with the changes you have not committed. After that the
        first computer can be off. The same menu moves the chat back later. This works for chats in a Git repository,
        and the dialog names what stays behind, such as very large files.
      </p>

      <h2>What Claude Code syncs across computers</h2>
      <ul>
        <li>
          <b>Sessions:</b> no. They are files <a href={TRANSCRIPTS}>on the computer where they ran</a>.
        </li>
        <li>
          <b>Your own settings:</b> no. <code>~/.claude/settings.json</code>{" "}
          <a href={CLAUDE_SETTINGS}>applies to one computer</a>. Those of a project, in{" "}
          <code>.claude/settings.json</code>, come along with Git once they are committed.
        </li>
        <li>
          <b>Memory:</b> a <code>CLAUDE.md</code> in the project comes along with Git. What Claude notes by itself{" "}
          <a href={CLAUDE_MEMORY}>is kept in your home folder</a>, and stays there.
        </li>
        <li>
          <b>Skills:</b> those of your claude.ai account <a href={CLAUDE_SKILLS}>are downloaded</a> where you sign in
          with it. Those in <code>~/.claude/skills</code> stay.
        </li>
      </ul>
      <p>
        When you open a chat from afar with Veynode, there is nothing to sync for this: you open the chat on the
        computer that has the settings and the memory already.
      </p>

      <h2>Move a Claude Code session by hand</h2>
      <p>Without Veynode, for when the first computer will be off, or is being replaced.</p>
      <ol>
        <li>
          End the session, and bring the code to the new computer with Git. The session does not contain it. Use the
          same version of Claude Code on both: the format of the file changes between versions.
        </li>
        <li>
          On the old computer, find the session's file. It is in a folder named after the path of your project:
          <Command text="ls -t ~/.claude/projects/*/*.jsonl" />
        </li>
        <li>
          Copy that file to the new computer. Then, in the folder of the project there, give its full path:
          <Command text="claude --resume /full/path/to/session.jsonl" />
        </li>
      </ol>
      <p>
        <a href={TRANSCRIPTS}>Anthropic's docs</a> say where sessions are kept. Such a file has all that was said and
        read in the session, so do not put it into a public repository.
      </p>

      <h2>What else you have of each computer</h2>
      <ul>
        <li>
          <b>The tabs beside a chat:</b> terminals, Git, files and web pages from its <code>localhost</code>.
        </li>
        <li>
          <b>Its whole desktop,</b> to look at and to use, where it has one.{" "}
          <a href="/remote-desktop">How that works, and its limits</a>.
        </li>
        <li>
          <b>Its apps, for an agent on another one:</b> name the computer with an @ in the chat, and the agent can use
          the apps on its screen. It asks you first.
        </li>
      </ul>

      <AcrossPart />

      <h2>What Veynode does not do</h2>
      <ul>
        <li>
          It does not keep chats or code in sync between computers. A chat is on one computer at a time. If it or its
          folder changed on both, Veynode does not merge them.
        </li>
        <li>
          A computer has to be on and online for you to reach its chats.{" "}
          <a href="/claude-code-laptop-closed">A closed laptop sleeps</a>.
        </li>
        <li>It does not share out work by itself: you say which computer a chat runs on.</li>
        <li>Macs with an Intel processor are not supported, and neither is Linux without glibc, such as Alpine.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={SEVERAL_FAQS} />
      <LangBar slug="several-computers" />
    </main>
  );
}
