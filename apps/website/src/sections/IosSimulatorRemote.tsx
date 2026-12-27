import { APP } from "../links";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { PhonePicture } from "../parts/PhonePicture";
import { type Row, Ways } from "../parts/Ways";

const IOS_MCP = "https://github.com/Veynode/ios-simulator-mcp-app";
const ANDROID_MCP = "https://github.com/Veynode/android-simulator-mcp-app";

export const IOS_SIMULATOR_FAQS: readonly FaqItem[] = [
  {
    asks: "Can I use my Mac's iOS Simulator from Windows, Linux or an iPad?",
    answer:
      "Yes. The simulator executes on your Mac, and any current browser shows and controls it. No Mac client or VPN is required on the device you hold.",
  },
  {
    asks: "Can I also open Xcode itself if something needs clicking?",
    answer:
      "Yes. Veynode includes full remote desktop for the same Mac, in another tab right beside the simulator and chat. See veynode.com/remote-desktop for how remote desktop works.",
    body: (
      <>
        Yes. Veynode includes full remote desktop for the same Mac, in another tab right beside the simulator and chat.{" "}
        <a href="/remote-desktop">How remote desktop works</a>.
      </>
    ),
  },
  {
    asks: "What about Android emulators and real Android phones?",
    answer:
      "Install the Android Simulator MCP App from the same Marketplace. It streams Android emulators and real Android devices connected over adb, on Mac, Windows or Linux.",
    body: (
      <>
        Install the <a href={ANDROID_MCP}>Android Simulator MCP App</a> from the same Marketplace. It streams Android
        emulators and real Android devices connected over adb, on Mac, Windows or Linux.
      </>
    ),
  },
  {
    asks: "Does this work on a headless Mac mini?",
    answer:
      "Yes, once macOS is logged in with Xcode installed. See veynode.com/mac-mini-server for setting up a headless Mac mini for coding agents.",
    body: (
      <>
        Yes, once macOS is logged in with Xcode installed.{" "}
        <a href="/mac-mini-server">Setting up a headless Mac mini for coding agents</a>.
      </>
    ),
  },
];

const ROWS: Row[] = [
  [
    "Where you see and tap it",
    "Any browser on a laptop, iPad or phone",
    "Another Mac, or a VNC app",
    "Only on the Mac running Xcode",
  ],
  [
    "Beside Claude Code or Codex",
    "Yes: in a tab next to the chat, and the agent can use it too",
    "A separate window",
    "Yes, next to your terminal or desktop app",
  ],
  ["Away from home", "Built-in encrypted gateway, no port to open", "Needs a VPN such as Tailscale", "No"],
  [
    "What is streamed",
    "Just the simulator (or the whole Mac desktop when you need Xcode)",
    "The whole Mac screen",
    "Local display",
  ],
  ["From Windows or Linux", "Yes, in any browser", "With a VNC client", "No"],
  ["Android emulators too", ["Yes, as a second MCP App", ANDROID_MCP], "Via the whole screen", "Yes"],
];

export function IosSimulatorRemote() {
  return (
    <main className="wrap" id="topic">
      <h1>Xcode's iOS Simulator, from any browser or phone</h1>
      <p className="lead">
        Apple's iOS Simulator only runs on macOS with Xcode. When your Mac sits on a desk or runs headless as a build
        box, Veynode streams the simulator into a tab beside Claude Code or Codex so you can view and tap it from a
        Windows or Linux laptop, an iPad, or your phone.
      </p>

      <h2>Three ways to reach it</h2>
      <Ways
        label="Three ways to use Xcode's iOS Simulator"
        names={["Veynode", "macOS Screen Sharing / VNC", "At the Mac"]}
        rows={ROWS}
      />

      <h2>Set it up with Veynode</h2>
      <div className="beside">
        <div>
          <ol>
            <li>
              On your Apple silicon Mac with Xcode and iOS simulators installed, install Veynode and sign in at{" "}
              <a href={APP}>app.veynode.com</a>. <a href="/install">Step by step</a>.
            </li>
            <li>
              Open the Marketplace in Veynode and install the <a href={IOS_MCP}>iOS Simulator MCP App</a>.
            </li>
            <li>
              Start a chat with Claude Code or Codex on that Mac and ask it to build and boot your app — or open the
              simulator tab without a chat.
            </li>
            <li>
              Open <code>app.veynode.com</code> from another laptop, an iPad or your phone. The simulator sits beside
              the chat, and you can tap, swipe and tell the agent what to fix.
            </li>
          </ol>
          <p>
            The simulator runs through the open <a href="/mcp-apps">MCP Apps</a> standard, so the agent can boot
            devices, install builds, tap elements and read logs while you watch the same live screen. Everything between
            your Mac and your browser <a href="/privacy">is encrypted from end to end</a>.
          </p>
        </div>
        <PhonePicture shows="ios" says="Xcode's iOS Simulator running on a Mac, tapped from a phone beside the chat" />
      </div>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>You still need a Mac (Apple silicon) with Xcode installed: nothing runs iOS Simulator without macOS.</li>
        <li>Because the screen streams from your Mac, responsiveness depends on your network connection.</li>
        <li>Hardware-only features (camera, Face ID hardware, real APNs push) still need a physical iPhone.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={IOS_SIMULATOR_FAQS} />
    </main>
  );
}
