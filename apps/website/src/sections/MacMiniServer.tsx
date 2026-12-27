import { APP } from "../links";
import { Command, SHELL_LINE } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import { type Row, Ways } from "../parts/Ways";

export const MAC_MINI_FAQS: readonly FaqItem[] = [
  {
    asks: "How do I control a Mac mini from an iPhone or iPad?",
    answer:
      "Install Veynode on the Mac mini and sign in, allow Accessibility and Screen Recording in Settings, Computers, then open app.veynode.com in the browser of the iPhone or iPad and choose the Mac mini. Its desktop appears with a trackpad under it. After a restart, someone has to log in to macOS once.",
  },
  {
    asks: "Why put coding agents on a Mac mini instead of my laptop?",
    answer:
      "Long agent runs keep going when you close your laptop or switch networks, your personal files stay on a separate machine, and macOS lets agents build and test iOS apps locally with Xcode.",
  },
  {
    asks: "Do I need an HDMI dummy plug?",
    answer:
      "Not for coding agents, terminals, Git or localhost web previews. If you run the Mac mini with no monitor and also want remote desktop or GUI apps, macOS sometimes needs a virtual display utility or a dummy plug to keep a desktop resolution active.",
    body: (
      <>
        Not for coding agents, terminals, Git or <code>localhost</code> web previews. If you run the Mac mini with no
        monitor and also want remote desktop or GUI apps, macOS sometimes needs a virtual display utility or a dummy
        plug to keep a desktop resolution active.
      </>
    ),
  },
  {
    asks: "Can I reach both my Mac mini and my laptop in one place?",
    answer:
      "Yes. Add both to the same Veynode account and their chats appear together. See veynode.com/several-computers for how multiple computers work.",
    body: (
      <>
        Yes. Add both to the same Veynode account and their chats appear together.{" "}
        <a href="/several-computers">How multiple computers work</a>.
      </>
    ),
  },
  {
    asks: "Can I run iOS Simulator on the Mac mini from an iPad or Windows PC?",
    answer:
      "Yes, using the iOS Simulator MCP App in a tab beside the chat. See veynode.com/ios-simulator-remote for how remote iOS Simulator works.",
    body: (
      <>
        Yes, using the iOS Simulator MCP App in a tab beside the chat.{" "}
        <a href="/ios-simulator-remote">How remote iOS Simulator works</a>.
      </>
    ),
  },
];

const REMOTE_CONTROL = "https://code.claude.com/docs/en/remote-control";

const ROWS: Row[] = [
  [
    "Agents",
    "Claude Code, Codex, OpenCode and more, in one list",
    "Any that runs in a terminal",
    ["Claude Code", REMOTE_CONTROL],
  ],
  [
    "What you see",
    "Chats, terminals, Git, localhost pages, iOS Simulator and the Mac's desktop",
    "A terminal",
    ["The chat", REMOTE_CONTROL],
  ],
  ["Network setup", "None: devices meet through an encrypted gateway", "Tailscale and Remote Login (SSH)", "None"],
  [
    "When your laptop closes",
    "Work goes on on the Mac mini",
    "Work goes on inside tmux",
    ["Work goes on while the Mac mini's terminal stays open", REMOTE_CONTROL],
  ],
  ["It tells you when it waits", "Yes", "Not by itself", ["Yes", `${REMOTE_CONTROL}#mobile-push-notifications`]],
  [
    "The Mac's whole screen",
    ["Yes, also from a phone", "/remote-desktop"],
    "No (add macOS Screen Sharing or VNC)",
    "No",
  ],
  ["Where you work from", "Any browser on a laptop, iPad or phone", "An SSH client", "The Claude app, or a browser"],
];

/** What it says of Remote Control is from Anthropic's docs: read them again before it changes. */
export function MacMiniServer() {
  return (
    <main className="wrap" id="topic">
      <h1>Remote control a headless Mac mini</h1>
      <p className="lead">
        A Mac mini without a monitor can be used from an iPhone, an iPad or a Windows PC: its desktop, and Claude Code
        and Codex, which go on working there while your laptop is shut. If you live in terminals, Tailscale with SSH and
        tmux is reliable and simple. If you only use Claude Code from one open terminal, take{" "}
        <a href={REMOTE_CONTROL}>Remote Control</a>. If you want Claude Code, Codex, Git diffs, <code>localhost</code>{" "}
        previews, iOS Simulator and the Mac's desktop in one browser tab on any device, take Veynode.
      </p>
      <p className="soft">
        We make Veynode. What we say about Remote Control is from Anthropic's docs, read on 28 December 2026.
      </p>

      <h2>The three ways</h2>
      <Ways
        label="Three ways to run coding agents on a headless Mac mini"
        names={["Veynode", "Tailscale, SSH and tmux", "Remote Control"]}
        rows={ROWS}
      />

      <h2>Set up the Mac mini with Veynode</h2>
      <div className="beside">
        <div>
          <ol>
            <li>
              Keep the Mac mini awake: in <b>System Settings, Energy</b>, turn on{" "}
              <b>Prevent automatic sleeping when the display is off</b>. Or from a terminal:
              <Command text="sudo pmset -a sleep 0 displaysleep 10" />
            </li>
            <li>Install Claude Code, Codex CLI and any local toolchains (such as Xcode) on the Mac mini.</li>
            <li>
              Install Veynode on the Mac mini:
              <Command text={SHELL_LINE} />
              It runs in the background and starts again when you log in. <a href="/install">Step by step</a>.
            </li>
            <li>
              Make a free account at <a href={APP}>app.veynode.com</a> and run <code>vn login</code> on the Mac mini so
              it joins your account.
            </li>
            <li>
              If you also want to control the Mac's screen remotely, open Settings, Computers in Veynode once while
              connected and allow Accessibility and Screen Recording. <a href="/remote-desktop">How that works</a>.
            </li>
            <li>
              Open <code>app.veynode.com</code> from your laptop, iPad or phone. The Mac mini appears in your list.
            </li>
          </ol>
          <p>
            No port forwarding or VPN is required, and traffic between the Mac mini and your other devices{" "}
            <a href="/privacy">is encrypted from end to end</a>. You can also{" "}
            <a href="/self-hosting">host the gateway yourself</a>.
          </p>
        </div>
        <PhonePicture shows="desk" says="Your headless Mac mini's desktop and coding agents, reached from anywhere" />
      </div>

      <h2>What you can reach on the Mac mini</h2>
      <div className="shots">
        <PhonePicture shows="home" says="Run Claude Code and Codex in parallel while your laptop stays shut" />
        <PhonePicture shows="web" says="Preview localhost pages built on the Mac mini without setting up a tunnel" />
        <PhonePicture shows="ios" says="Build and tap through Xcode's iOS Simulator from your phone or laptop" />
      </div>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>Mac minis with an Intel processor are not supported; Veynode requires Apple silicon and macOS 13+.</li>
        <li>
          After a reboot, someone has to log in to macOS once before remote desktop or GUI apps are available. The
          FileVault and macOS login screens are not shown.
        </li>
        <li>
          A task at a set time runs once somebody has logged in. For a script that must run before that, use{" "}
          <code>launchd</code>.
        </li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={MAC_MINI_FAQS} />
      <LangBar slug="mac-mini-server" />
    </main>
  );
}
