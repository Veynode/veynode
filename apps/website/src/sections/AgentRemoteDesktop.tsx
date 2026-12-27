import { APP } from "../links";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import { type Row, Ways } from "../parts/Ways";

export const AGENT_REMOTE_DESKTOP_FAQS: readonly FaqItem[] = [
  {
    asks: "How do I finish an OAuth sign-in or passkey prompt while away?",
    answer:
      "Open the computer's desktop tab in Veynode on your phone, use the trackpad to focus the browser or popup, complete the sign-in yourself, and return to the chat tab so the agent can continue.",
  },
  {
    asks: "What if I forgot to start Claude Code remote control before leaving my desk?",
    answer:
      "Because Veynode runs in the background as a daemon, you can open your computer's desktop or start a new chat (or continue an existing session) from any browser without having opened a remote session ahead of time.",
  },
  {
    asks: "Does an agent control another computer without asking?",
    answer:
      "No. When you name another computer with @ in a chat, the agent asks before using the apps on its screen, and you can watch its pointer and interrupt at any time.",
    body: (
      <>
        No. When you name another computer with <code>@</code> in a chat, the agent asks before using the apps on its
        screen, and you can watch its pointer and interrupt at any time.
      </>
    ),
  },
  {
    asks: "What if I only need Xcode's iOS Simulator or an Android emulator?",
    answer:
      "You can stream just the simulator without opening the whole desktop. See veynode.com/ios-simulator-remote for how remote iOS Simulator works.",
    body: (
      <>
        You can stream just the simulator without opening the whole desktop.{" "}
        <a href="/ios-simulator-remote">How remote iOS Simulator works</a>.
      </>
    ),
  },
];

const ROWS: Row[] = [
  [
    "Apps you open on the phone",
    "One browser web app",
    "Two apps: Claude (or ChatGPT) plus Chrome Remote Desktop",
    "SSH client plus a VNC client",
  ],
  [
    "When the agent hits a login or popup",
    "Tap the alert and step straight into the desktop beside the chat",
    "Switch apps manually and hunt for the right window",
    "Open VNC over VPN and find the window",
  ],
  [
    "Shared handover with computer use",
    "Yes: touch the screen and the agent waits until you are done",
    "No: the remote-desktop app knows nothing about the agent",
    "No",
  ],
  ["Agent on one computer using apps on another", "Yes: name it with @ in the chat; it asks first", "No", "No"],
  [
    "If you forgot to start a remote session",
    "Veynode runs in the background already",
    "Connect via remote desktop first, then start it",
    "SSH in first, then start tmux",
  ],
  [
    "Network setup",
    "Built-in E2E encrypted gateway, or self-host in one command",
    "Vendor relays",
    "Needs a VPN such as Tailscale",
  ],
];

export function AgentRemoteDesktop() {
  return (
    <section className="wrap" id="topic">
      <h2>When chat and SSH hit a wall</h2>
      <p>
        Reading an agent's messages on a phone works right up until the task touches a real graphical desktop. Those are
        the moments where pure chat wrappers and SSH clients leave you stuck:
      </p>
      <ul>
        <li>
          <b>OAuth logins, 2FA and CAPTCHAs:</b> the agent opens a browser sign-in or waits for you to complete a step
          only a person should do.
        </li>
        <li>
          <b>macOS and Windows system dialogs:</b> a permission prompt, keychain popup or installer window blocks the
          rest of the task until someone clicks it.
        </li>
        <li>
          <b>Forgetting to start a remote session before leaving:</b> your coding agent is running in a desktop terminal
          at home without remote control turned on.
        </li>
        <li>
          <b>Testing native desktop apps and simulators:</b> a web tunnel covers <code>localhost</code>, not a native
          Mac, Windows or Linux GUI app.
        </li>
        <li>
          <b>Handing over control during computer use:</b> watching what an agent clicks on screen and stepping in
          yourself the moment it stalls.
        </li>
      </ul>

      <h2>Three ways people handle it</h2>
      <Ways
        label="Three ways to handle desktop tasks for coding agents"
        names={["Veynode", "Remote Control + Chrome Remote Desktop", "SSH + VNC"]}
        rows={ROWS}
      />

      <h2>Watch an agent use the screen, and step in at any time</h2>
      <div className="beside">
        <div>
          <p>
            In Veynode, your computer's desktop lives in the same tab bar as Claude Code, Codex, terminals, Git and{" "}
            <code>localhost</code> previews. You do not juggle two apps.
          </p>
          <p>
            <b>On the same computer:</b> when an agent drives an app on the screen, you watch its pointer live. The
            moment you touch the trackpad or mouse, the agent yields and waits until you are done.
          </p>
          <p>
            <b>Across computers with @:</b> name another computer in your account — like <code>@Linux box</code> or{" "}
            <code>@Mac mini</code> — inside a chat running on your laptop. The agent asks for permission first, then
            works on the other computer's screen while you watch beside the chat.
          </p>
          <p>
            On a phone, the screen sits above a dedicated trackpad so your finger never covers small buttons.{" "}
            <a href="/remote-desktop">Try the live trackpad demo</a>.
          </p>
        </div>
        <PhonePicture shows="desk" says="Step straight into the desktop beside your agent chat on a phone" />
      </div>

      <h2>Set it up</h2>
      <ol>
        <li>
          Make a free account at <a href={APP}>app.veynode.com</a> and add your computers.{" "}
          <a href="/install">Step by step, for Mac, Windows and Linux</a>.
        </li>
        <li>
          On each Mac you want to control or let agents use, open Settings, Computers in Veynode once and allow
          Accessibility and Screen Recording. (Windows and Linux X11 need nothing extra.)
        </li>
        <li>
          Open <code>app.veynode.com</code> on your phone, iPad or laptop. Open a computer's desktop tab whenever you
          need to take over — or type <code>@</code> in a chat to let an agent ask to use another computer's apps.
        </li>
      </ol>
      <p className="note">
        Running an always-on machine at home? See <a href="/mac-mini-server">setting up a headless Mac mini</a>.
      </p>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>After a restart, somebody has to log in at the computer first. The login screen itself is not shown.</li>
        <li>On Windows, administrator confirmation (UAC) dialogs are not shown remotely.</li>
        <li>On Linux, Wayland desktops are not supported yet (use an X11 / Xorg session).</li>
        <li>Macs with an Intel processor are not supported; Veynode requires Apple silicon.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={AGENT_REMOTE_DESKTOP_FAQS} />
      <LangBar slug="agent-remote-desktop" />
    </section>
  );
}
