import { APP } from "../links";
import { Command, SHELL_LINE } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import { CHATGPT_LINUX, CHATGPT_REMOTE, CLAUDE_LINUX, CLAUDE_SSH } from "../parts/sources";
import { type Row, Ways } from "../parts/Ways";

const REMOTE_CONTROL = "https://code.claude.com/docs/en/remote-control";

const ROWS: Row[] = [
  [
    "Distributions",
    "Those with glibc, such as Ubuntu, Debian, Fedora and Arch",
    ["Ubuntu 22.04 and Debian 12 or later. Not Fedora or Arch", CLAUDE_LINUX],
    ["Ubuntu 24.04 and 26.04, Debian 13, Fedora 43 and 44, Arch", CHATGPT_LINUX],
  ],
  ["Agents", "Claude Code, Codex, OpenCode, Antigravity and more", "Claude Code", "Codex"],
  [
    "What it is",
    "A page in the browser, or a window of its own",
    ["A desktop app, in beta", CLAUDE_LINUX],
    ["A desktop app, in preview", CHATGPT_LINUX],
  ],
  [
    "A server without a screen",
    "Runs on it. You open it from anywhere",
    ["Over SSH, from the app on another computer", CLAUDE_SSH],
    ["Over SSH, from the app on another computer", CHATGPT_REMOTE],
  ],
  [
    "Agents use other apps on the screen",
    "Yes, with X11",
    ["Not on Linux yet", CLAUDE_LINUX],
    ["Not on Linux yet", CHATGPT_LINUX],
  ],
  [
    "From a phone",
    ["Yes", "/claude-code-on-phone"],
    ["Claude Code, with Remote Control", REMOTE_CONTROL],
    ["OpenAI's guide names Macs and Windows computers", CHATGPT_REMOTE],
  ],
];

export const LINUX_FAQS: readonly FaqItem[] = [
  {
    asks: "Is there a Claude desktop app for Linux?",
    answer:
      "Yes, in beta, for Ubuntu 22.04 or later and Debian 12 or later. It has Claude Code in it. For Fedora, Arch and others, Anthropic points to the CLI.",
  },
  {
    asks: "Can I install Claude Desktop on Fedora or Arch?",
    answer:
      "Not from Anthropic, on 28 December 2026: only distributions based on Debian are supported. There are packages by others. Or use the Claude Code CLI, by itself or in Veynode, which runs on both.",
  },
  {
    asks: "Is there a Codex app for Linux?",
    answer:
      "Yes. Codex is in the ChatGPT desktop app, which is a preview on Linux, for Ubuntu 24.04 and 26.04, Debian 13, Fedora 43 and 44, and Arch.",
  },
  {
    asks: "Does it work on Wayland?",
    answer:
      "Veynode's chats, terminals, Git and web pages do. Seeing and using the whole screen of the Linux computer from another device needs a session with X11.",
  },
  {
    asks: "Does it work in WSL?",
    answer:
      "On Windows, install Veynode for Windows from the Microsoft Store. We have not tested it inside WSL. Anthropic and OpenAI both have guides for theirs with WSL.",
  },
];

/** What it says of the others is from their docs, and both are previews: read them again before it changes. */
export function LinuxApp() {
  return (
    <main className="wrap" id="topic">
      <h1>Claude Code and Codex on Linux, with a GUI</h1>
      <p className="lead">
        Both have an official app for Linux now. For Claude on Ubuntu or Debian, take Claude Desktop, a beta. For Codex
        on Ubuntu, Debian, Fedora or Arch, take the ChatGPT app, a preview. Take Veynode for Claude Code on Fedora or
        Arch, for both agents in one place, or for a server without a screen.
      </p>
      <p className="soft">
        We make Veynode. What we say about the others is from <a href={CLAUDE_LINUX}>Anthropic's</a> and{" "}
        <a href={CHATGPT_LINUX}>OpenAI's</a> docs, read on 28 December 2026.
      </p>

      <h2>The three apps</h2>
      <Ways
        label="Three apps for coding agents on Linux"
        names={["Veynode", "Claude Desktop", "ChatGPT"]}
        rows={ROWS}
      />

      <h2>Which one for your distribution</h2>
      <ul>
        <li>
          <b>Ubuntu, Debian and Mint.</b> All three on a current version. Mint is not on either list of tested ones, but
          it is based on Ubuntu.
        </li>
        <li>
          <b>Fedora.</b> The ChatGPT app for Codex. For Claude Code, the CLI or Veynode.
        </li>
        <li>
          <b>Arch, CachyOS and others based on it.</b> The ChatGPT app is for Arch itself. For Claude Code, the CLI or
          Veynode.
        </li>
        <li>
          <b>Alpine.</b> None of the three. Veynode needs glibc, and Alpine has musl.
        </li>
      </ul>

      <h2>Set up Veynode on Linux</h2>
      <div className="beside">
        <div>
          <ol>
            <li>Install the Claude Code or Codex CLI, and sign in to it.</li>
            <li>
              Run this. It is the same line on every distribution, for x64 and arm64:
              <Command text={SHELL_LINE} />
            </li>
            <li>
              Open the address that it prints. For a window of its own, run <code>vn desktop</code>.
            </li>
            <li>Press New, and choose the folder and the agent.</li>
            <li>
              To reach it from elsewhere, make a free account at <a href={APP}>app.veynode.com</a> and run{" "}
              <code>vn login</code>.
            </li>
          </ol>
          <p>
            On one computer you need no account. Beside each chat are Git, terminals, files and the web pages that the
            agent builds.
          </p>
        </div>
        <PhonePicture shows="desk" says="The whole desktop of a computer, on the phone" />
      </div>

      <h2>On a server without a screen</h2>
      <p>
        Run the same line over SSH, and then <code>vn login</code>. It shows a page to open on any device, which puts
        the server into your account. After that you start chats on it from your laptop or{" "}
        <a href="/claude-code-on-phone">your phone</a>, and they go on when you disconnect. If Veynode says that it ends
        when you log out, run the line with <code>loginctl</code> that it shows, once.{" "}
        <a href="/claude-code-codex-on-server">All ways to use agents on a server</a>.
      </p>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>
          The whole screen from another device needs X11. Newer versions of GNOME, as in Fedora 43 and Ubuntu 26.04, no
          longer have a session with it.
        </li>
        <li>
          On Ubuntu 24.04 and later, the browser that Veynode brings for web pages can need a permission once. Veynode
          shows the command.
        </li>
        <li>Distributions without glibc are not supported.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={LINUX_FAQS} />
      <LangBar slug="claude-code-linux-app" />
    </main>
  );
}
