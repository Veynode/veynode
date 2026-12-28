import { APP } from "../links";
import { Command, SHELL_LINE } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import {
  CMUX,
  CMUX_IOS,
  CMUX_LINUX,
  CMUX_SITE,
  CMUX_TUI,
  CMUX_WINDOWS,
  HERDR,
  HERDR_MOBILE,
  PSMUX,
  WMUX,
} from "../parts/sources";
import { type Row, Ways } from "../parts/Ways";

const ROWS: Row[] = [
  [
    "Windows",
    "Windows 11",
    ["Yes, x64", HERDR],
    ["Windows 10 and 11", WMUX],
    ["Not yet. There is a waitlist", CMUX_LINUX],
  ],
  [
    "Linux",
    "Yes, x64 and ARM64",
    ["Yes, x64 and ARM64", HERDR],
    ["Experimental builds", WMUX],
    ["npx cmux, in a terminal. A waitlist for the app", CMUX_TUI],
  ],
  [
    "What you work in",
    "Chats, with terminals, Git, files and web pages in tabs",
    ["Each agent in a terminal of its own", HERDR],
    ["Terminals in split panes, with a Git worktree for each task", WMUX],
    ["Terminals, chats and browser tabs", CMUX_SITE],
  ],
  [
    "From your phone",
    "In any browser",
    ["Apps for iPhone and Android", HERDR_MOBILE],
    ["An iPhone app", WMUX],
    ["An iPhone app, connected to your Mac", CMUX_IOS],
  ],
  ["Licence", "AGPL-3.0", ["Apache-2.0", HERDR], ["MIT", WMUX], ["GPL-3.0", CMUX]],
];

export const CMUX_FAQS: readonly FaqItem[] = [
  {
    asks: "Is there a cmux for Windows?",
    answer:
      "Not as of 28 December 2026. You can join a waitlist for Windows on cmux.com. The request on GitHub, number 1012, is still open, and there is no date.",
  },
  {
    asks: "Does cmux run on Linux?",
    answer:
      "The Mac app does not. The version for terminals does, with npx cmux, on x64 and ARM64. The Mac app can also connect to Linux machines over SSH.",
  },
  {
    asks: "Can I use cmux in WSL?",
    answer:
      "WSL has a Linux inside, so npx cmux is the one to try. cmux does not name WSL as a supported system, and we have not tested it.",
  },
  {
    asks: "Can Veynode replace cmux?",
    answer:
      "That depends. If you want to run several agents at once, hear when one needs you, and have terminals and web pages beside them, yes. If you want a fast native terminal, take Herdr or wmux.",
  },
];

/** What it says of the others is from their sites and repositories: read them again before it changes. */
export function CmuxAlternative() {
  return (
    <main className="wrap" id="topic">
      <h1>cmux for Windows and Linux: what there is, and alternatives</h1>
      <p className="lead">
        The cmux desktop app is for macOS only. For Windows there is nothing to install yet, only a waitlist. On Linux
        you can run <code>npx cmux</code>, a version that lives in your terminal. Herdr is the closest to cmux on both,
        and wmux is worth a look on Windows. If you would rather have chats, and go on in your phone's browser, take
        Veynode.
      </p>
      <p className="soft">
        We make Veynode. What we say about the others is from their sites and repositories, read on 28 December 2026.
      </p>

      <h2>What runs on Windows and Linux</h2>
      <Ways
        label="Alternatives to cmux for Windows and Linux, compared"
        names={["Veynode", "Herdr", "wmux", "cmux itself"]}
        rows={ROWS}
      />

      <h2>Which one to take</h2>
      <ul>
        <li>
          <b>
            <a href={HERDR}>Herdr</a>
          </b>{" "}
          is the closest to cmux: real terminals, all agents in one sidebar, and all three systems.
        </li>
        <li>
          <b>
            <a href={WMUX}>wmux</a>
          </b>{" "}
          if you are mostly on Windows, and want several tasks at once, each in its own worktree, and then keep the
          changes that you pick.
        </li>
        <li>
          <b>
            tmux, or <a href={PSMUX}>psmux</a>
          </b>{" "}
          if you only need split panes and sessions that go on when you disconnect. psmux is a native tmux for Windows.
        </li>
        <li>
          <b>cmux</b> if you have a Mac as well. It can open workspaces on Linux machines over SSH.
        </li>
        <li>
          <b>Veynode</b> if you prefer chats to terminals, have several computers with different systems, or work from
          your phone a lot.
        </li>
      </ul>

      <h2>cmux in a Linux terminal</h2>
      <p>
        cmux has a <a href={CMUX_TUI}>version for terminals</a> on npm, for Linux on x64 and ARM64. You need Node.js:
      </p>
      <Command text="npx cmux" />
      <p>
        <b>Ctrl+B</b> and then <b>?</b> lists the keys. <b>Ctrl+B</b> and then <b>D</b> leaves it without ending it.
      </p>
      <p>
        The download on <a href={CMUX_LINUX}>cmux.com/linux</a> is another program, cmux Browser: a browser with agents
        in it, as an experimental nightly build. It is not the Mac app on Linux.
      </p>

      <h2>With Veynode</h2>
      <div className="beside">
        <div>
          <ol>
            <li>Install the Claude Code or Codex CLI, and sign in to it.</li>
            <li>
              On Windows 11, <a href="/install">install Veynode</a> from the Microsoft Store. On Linux, run this:
              <Command text={SHELL_LINE} />
            </li>
            <li>
              Make a free account at <a href={APP}>app.veynode.com</a>. On Linux, then run <code>vn login</code>. On
              Windows, sign in to the app.
            </li>
            <li>Press New, and choose the computer, the folder and the agent.</li>
          </ol>
          <p>
            On your phone, open the same address and go on. Tabs can be split, with up to four panes beside a chat. When
            an agent needs you, your computer and your phone both tell you.
          </p>
        </div>
        <PhonePicture shows="home" says="Chats on Windows, Linux and a Mac in one list" />
      </div>

      <h2>What Veynode does not do</h2>
      <ul>
        <li>
          It is no terminal emulator. It does not read your Ghostty config, and has no commands to drive it as cmux
          does.
        </li>
        <li>It needs Windows 11, or Linux with glibc. Alpine does not work.</li>
        <li>It has no app in the App Store or on Google Play. It is a web app.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={CMUX_FAQS} />
      <p>
        See also: <a href={CMUX_WINDOWS}>the request for cmux on Windows</a>,{" "}
        <a href="/claude-code-linux-app">Claude Code and Codex on Linux</a>, and{" "}
        <a href="/compare">Veynode compared with Orca and T3 Code</a>.
      </p>
      <LangBar slug="cmux-windows-linux" />
    </main>
  );
}
