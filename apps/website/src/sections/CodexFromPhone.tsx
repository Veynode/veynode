import { APP } from "../links";
import { Command, SHELL_LINE } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import { type Row, Ways } from "../parts/Ways";

const CODEX = "https://learn.chatgpt.com/docs/remote-connections";

const ROWS: Row[] = [
  [
    "Computers",
    "Macs with Apple silicon, Windows 11 and Linux, also without a screen",
    ["Macs and Windows computers with the ChatGPT desktop app", CODEX],
    "Any that you can reach with SSH",
  ],
  [
    "What the computer needs",
    "Veynode and the Codex CLI",
    ["The ChatGPT desktop app. The CLI alone is not enough", CODEX],
    "An SSH server, tmux and the Codex CLI",
  ],
  [
    "What has to stay open",
    "Nothing: Veynode runs in the background",
    ["The ChatGPT desktop app", CODEX],
    "The tmux session",
  ],
  ["It tells you when it waits", "Yes", ["Yes", CODEX], "Not by itself"],
  ["Other agents", "Claude Code, OpenCode and more, in the same list", "Codex only", "Any that runs in a terminal"],
  ["On the phone", "Web app on the Home Screen", "The ChatGPT app", "An app for SSH"],
];

export const CODEX_FAQS: readonly FaqItem[] = [
  {
    asks: "Can I control Codex on a Linux server from my phone?",
    answer:
      "With Veynode, yes: install the Codex CLI and Veynode on the server, and the phone reaches it directly, also without a desktop. OpenAI's guide names Macs and Windows computers with the ChatGPT desktop app as the ones a phone can control. A Linux machine can be added to that desktop app as an SSH host.",
  },
  {
    asks: "What about the codex remote-control command?",
    answer:
      "The Codex CLI has it, marked as experimental: it starts a server for remote control and prints a pairing code. OpenAI's guide for phones does not mention it, and says that the setup for a phone starts in the desktop app and not in the CLI.",
  },
  {
    asks: "Why does my phone not connect to Codex?",
    answer:
      "With the ChatGPT app, check that the computer is awake and online, that the ChatGPT desktop app is open, that Allow other devices to connect is on, and that both use the same account and workspace. If it still fails, pair them again with the QR code.",
  },
  {
    asks: "Do I have to open a port or set up a VPN?",
    answer:
      "Not with Veynode. Your devices meet through a gateway, which passes on what it cannot read. You can use ours, or run your own (veynode.com/self-hosting).",
    body: (
      <>
        Not with Veynode. Your devices meet through a gateway, which passes on what it cannot read. You can use ours, or{" "}
        <a href="/self-hosting">run your own</a>.
      </>
    ),
  },
  {
    asks: "Can I use Claude Code from the same place?",
    answer:
      "Yes. In Veynode, Codex and Claude Code stand in one list, with the same notifications and approvals. See veynode.com/claude-code-on-phone. Google Antigravity can be there too.",
    body: (
      <>
        Yes. In Veynode, Codex and Claude Code stand in one list, with the same notifications and approvals.{" "}
        <a href="/claude-code-on-phone">Claude Code from your phone</a>. Google Antigravity can be there too:{" "}
        <a href="/antigravity-from-phone">Antigravity remote control</a>.
      </>
    ),
  },
];

/** What it says of the ChatGPT app is from OpenAI's docs: read them again before it changes. */
export function CodexFromPhone() {
  return (
    <main className="wrap" id="topic">
      <h1>Control Codex from your phone</h1>
      <p className="lead">
        Codex goes on running on your computer. From the phone you see what it does, approve it and tell it what is
        next. With the ChatGPT desktop app on a Mac or a Windows computer, take the ChatGPT app. To reach a Linux server
        directly, with the Codex CLI alone, or with Claude Code in the same list, take Veynode. If you like terminals,
        take SSH with tmux.
      </p>
      <p className="soft">
        We make Veynode. What we say about the ChatGPT app is from OpenAI's docs, read on 28 December 2026.
      </p>

      <h2>The three ways</h2>
      <Ways
        label="Three ways to control Codex from a phone"
        names={["Veynode", "ChatGPT app", "SSH and tmux"]}
        rows={ROWS}
      />

      <h2>With the ChatGPT app</h2>
      <ol>
        <li>
          On the computer, open the ChatGPT desktop app, then <b>Settings, Connections, Control this Mac or PC</b>.
        </li>
        <li>Allow remote access, and scan the QR code with your phone.</li>
        <li>
          Leave the computer awake and the desktop app open. <a href={CODEX}>OpenAI's guide</a> has the rest.
        </li>
      </ol>

      <h2>With Veynode, also on Linux</h2>
      <div className="beside">
        <div>
          <ol>
            <li>Install the Codex CLI on the computer, and sign in to it there.</li>
            <li>
              Make a free account at <a href={APP}>app.veynode.com</a>.
            </li>
            <li>
              On a Mac or on Linux, also over SSH, run this and then <code>vn login</code>:
              <Command text={SHELL_LINE} />
              On Windows, get Veynode from the Microsoft Store and sign in there. <a href="/install">Step by step</a>.
            </li>
            <li>
              On the phone, open the same address, sign in, and add it to the Home Screen.{" "}
              <a href="/web-app#add">Each step</a>.
            </li>
            <li>In Settings, Notifications, switch them on. The phone tells you when Codex waits for you.</li>
            <li>Press New, and choose the computer, the folder and Codex.</li>
          </ol>
          <p>
            Codex stays the one that you installed, with the sign-in it has there. Your code stays on that computer, and
            what your devices say to each other <a href="/privacy">is encrypted from end to end</a>.
          </p>
        </div>
        <PhonePicture shows="home" says="Codex and Claude Code on all your computers, in one list" />
      </div>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>
          The computer has to be on. It does not go to sleep by itself while an agent works, but{" "}
          <a href="/claude-code-laptop-closed">a closed laptop does</a>.
        </li>
        <li>Veynode has no app in the App Store or on Google Play. It is a web app.</li>
        <li>Macs with an Intel processor are not supported.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={CODEX_FAQS} />
      <LangBar slug="codex-from-phone" />
    </main>
  );
}
