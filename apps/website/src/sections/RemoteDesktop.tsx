import { APP } from "../links";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { type Row, Ways } from "../parts/Ways";

export const REMOTE_DESKTOP_FAQS: readonly FaqItem[] = [
  {
    asks: "Why is there a trackpad under the screen instead of just tapping?",
    answer:
      "Desktop buttons and window controls are too small for a fingertip, and your finger hides what you are trying to hit. With a trackpad underneath, one finger moves the pointer accurately while the whole screen stays visible, and Esc, Ctrl and the arrow keys sit right below when you need a keyboard shortcut.",
  },
  {
    asks: "Is it safe?",
    answer:
      "The picture and what you type are encrypted between your devices, and the gateway between them cannot read them. Only devices in your account get in. See veynode.com/privacy for what we can see, and what not.",
    body: (
      <>
        The picture and what you type are encrypted between your devices, and the gateway between them cannot read them.
        Only devices in your account get in. <a href="/privacy">What we can see, and what not</a>.
      </>
    ),
  },
  {
    asks: "Do I have to open a port or set up a VPN?",
    answer: "No. Your devices meet through our gateway, or one that you run yourself (see veynode.com/self-hosting).",
    body: (
      <>
        No. Your devices meet through our gateway, or <a href="/self-hosting">one that you run yourself</a>.
      </>
    ),
  },
  {
    asks: "What if the computer is locked, or asleep?",
    answer:
      "A locked Mac can be unlocked from the phone, and so can a Windows computer once you turn that on in Settings, but not with the version from the Microsoft Store. A computer that sleeps cannot be reached: turn that off in its settings if you want to get to it at any time. While an agent works it stays awake by itself.",
  },
];

/** As the app says it: features/desktop/GuideDialog.tsx of apps/web. */
const HANDS: [does: string, how: string][] = [
  ["Move the pointer", "One finger on the trackpad. A fast one goes further"],
  ["Click", "Tap the picture right where you want it, or the trackpad to click at the pointer"],
  ["Right click", "Tap with two fingers"],
  ["Scroll", "Two fingers, or hold the ball and push it"],
  ["Drag", "Tap and move at once"],
  ["Zoom into the picture", "Pinch"],
  ["All windows, or another space, on a Mac", "Three fingers up, or to the side"],
];

const CHROME = "https://support.google.com/chrome/answer/1649523";
const RUSTDESK = "https://rustdesk.com/";

const ROWS: Row[] = [
  [
    "On a phone",
    "Browser web app with trackpad under the screen, no app store",
    ["Mobile app with trackpad mode", CHROME],
    ["Mobile app", RUSTDESK],
    "VNC client app",
  ],
  ["Coding agents beside the screen", "Yes: Claude Code, Codex, terminals, Git and localhost", "No", "No", "No"],
  ["Step in while an agent uses the desktop", "Yes: touch it and the agent pauses", "No", "No", "No"],
  [
    "Network setup",
    "Built-in E2E encrypted gateway, or self-host in one command",
    "Google account relay",
    "Public or self-hosted relay",
    "Needs VPN such as Tailscale",
  ],
  ["Open source", "AGPL-3.0", "No", "AGPL-3.0", "Varies"],
];

export function RemoteDesktop() {
  return (
    <section className="wrap" id="topic">
      <h2>Why a trackpad works better on a phone</h2>
      <p>
        The screen is on top and a trackpad is under it, so your finger never covers what you want to press. Under that
        are the keys a phone does not have, such as Esc, Ctrl and the arrows.
      </p>
      <dl>
        {HANDS.map(([does, how]) => (
          <div key={does}>
            <dt>{does}</dt>
            <dd>{how}</dd>
          </div>
        ))}
      </dl>
      <p className="soft">
        On another computer it is simpler: your mouse and your keyboard work there, also in full screen.
      </p>

      <h2>How it compares</h2>
      <Ways
        label="Veynode compared with Chrome Remote Desktop, RustDesk and VNC"
        names={["Veynode", "Chrome Remote Desktop", "RustDesk", "VNC / Screen Sharing"]}
        rows={ROWS}
      />

      <h2>Set it up</h2>
      <ol>
        <li>
          Make an account at <a href={APP}>app.veynode.com</a>, and paste the line it shows into a terminal on the
          computer. <a href="/install">Step by step, for all three systems</a>.
        </li>
        <li>
          Do this once while you still sit at it:
          <ul>
            <li>
              <b>Mac:</b> in Veynode, open Settings, Computers, choose the Mac, and allow Accessibility and Screen
              Recording. macOS asks for both.
            </li>
            <li>
              <b>Windows:</b> nothing more.
            </li>
            <li>
              <b>Linux:</b> nothing more, if its desktop runs on X11. With Wayland, choose a session with X11 or “Xorg”
              on the login screen, where it offers one.
            </li>
          </ul>
        </li>
        <li>Open app.veynode.com on the phone, sign in, and press the picture of the computer.</li>
      </ol>

      <h2>With an agent at work</h2>
      <p>
        A screen alone tells you nothing until you look. In Veynode it stands beside the chats of your agents. When
        Claude Code or Codex needs something that only you can do, such as a sign-in, your phone tells you and leads you
        to the right place. The agents can use the apps on that screen too, if you let them, and you can watch them do
        it. <a href="/agent-remote-desktop">Remote desktop for coding agents</a>, or{" "}
        <a href="/claude-code-on-phone">Claude Code on a phone, step by step</a>.
      </p>

      <h2>What does not work</h2>
      <ul>
        <li>After a restart, somebody has to log in at the computer first. The login screen itself is not shown.</li>
        <li>On Windows, the question for an administrator is not shown either.</li>
        <li>
          On Linux, Wayland does not work, and neither does a server without a desktop. Its terminals and agents do.
        </li>
        <li>For your microphone, a Mac or a Windows computer needs a driver, which you install in Settings.</li>
        <li>Windows is the newest of the systems that Veynode runs on.</li>
      </ul>

      <h2>When something else is better</h2>
      <p>
        If you want only a screen and no agents, take a program made for that alone. They are far older and better
        tried: <a href={CHROME}>Chrome Remote Desktop</a> is free too, and Windows Pro has its own. For helping somebody
        else with their computer, Veynode is the wrong tool: all computers in an account belong to one person.
      </p>

      <h2>Questions</h2>
      <FaqList items={REMOTE_DESKTOP_FAQS} />
      <LangBar slug="remote-desktop" />
    </section>
  );
}
