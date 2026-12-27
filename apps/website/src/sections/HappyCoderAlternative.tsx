import { APP, GITHUB, NPM } from "../links";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { type Row, Ways } from "../parts/Ways";

export const HAPPY_CODER_FAQS: readonly FaqItem[] = [
  {
    asks: "How does Veynode differ from Happy Coder and VibeTunnel?",
    answer:
      "Happy Coder focuses on native iOS and Android apps and multiplayer sessions. VibeTunnel streams raw local terminals (vt) to a browser over your own tunnel. Veynode puts Claude Code, Codex and other agents beside terminals, Git diffs, live localhost previews, phone simulators and the computer's whole desktop in one browser app.",
    body: (
      <>
        Happy Coder focuses on native iOS and Android apps and multiplayer sessions. VibeTunnel streams raw local
        terminals (<code>vt</code>) to a browser over your own tunnel. Veynode puts Claude Code, Codex and other agents
        beside terminals, Git diffs, live <code>localhost</code> previews, phone simulators and the computer's whole
        desktop in one browser app.
      </>
    ),
  },
  {
    asks: "When should I choose Happy Coder or VibeTunnel instead of Veynode?",
    answer:
      "Choose Happy Coder if you want native App Store or Google Play apps, multiplayer sessions with a colleague, or an MIT licence. Choose VibeTunnel if you want your exact raw terminal in a browser over Tailscale or ngrok under an MIT licence.",
  },
  {
    asks: "Does Veynode need an App Store app or Tailscale to work remotely?",
    answer:
      "No. Veynode runs as a web app you add to your Home Screen on iPhone, iPad or Android, and connects your devices through an end-to-end encrypted gateway (ours or one you self-host with one command) without opening ports or configuring a VPN.",
  },
];

const HAPPY = "https://github.com/slopus/happy";
const HAPPY_SITE = "https://happy.engineering/";
const VIBETUNNEL = "https://github.com/amantus-ai/vibetunnel";
const VIBETUNNEL_SITE = "https://vibetunnel.sh/";

const ROWS: Row[] = [
  [
    "Made for",
    "Chats, terminals, Git, localhost previews, simulators and desktops across all your computers",
    ["Encrypted mobile and desktop companion for coding agents, with multiplayer", HAPPY],
    ["Any local terminal streamed straight into a browser", VIBETUNNEL],
  ],
  [
    "Agents",
    "Claude Code, Codex, OpenCode and more",
    ["Claude Code, Codex, Grok, Gemini and ACP agents", HAPPY],
    ["Any CLI tool wrapped with vt", VIBETUNNEL],
  ],
  [
    "On a phone",
    "Web app on the Home Screen. No app in the stores",
    ["Native iOS and Android apps", HAPPY],
    ["Any mobile browser", VIBETUNNEL_SITE],
  ],
  [
    "Away from home",
    "Built-in end-to-end encrypted gateway, or host your own",
    ["End-to-end encrypted relay", HAPPY_SITE],
    ["Pair with a tunnel of your own, such as Tailscale or ngrok", VIBETUNNEL],
  ],
  [
    "Beside the chat",
    "Terminals, Git diffs, files, localhost pages, MCP Apps and the whole desktop",
    ["Agent chat, multiplayer sessions and plugins", HAPPY],
    ["Live terminal with dynamic session titles", VIBETUNNEL],
  ],
  ["The computer's whole screen", ["Yes, also from a phone", "/remote-desktop"], "No", "No"],
  [
    "Several computers",
    ["All in one list", "/several-computers"],
    ["Multiple devices in one account", HAPPY],
    ["One VibeTunnel server per machine", VIBETUNNEL],
  ],
  [
    "Runs on",
    "macOS (Apple silicon), Windows 11, Linux",
    ["macOS, Windows, Linux", HAPPY],
    ["macOS menu-bar app (Apple silicon), or Node.js CLI on Linux and Intel Mac", VIBETUNNEL],
  ],
  ["Licence", ["AGPL-3.0", `${GITHUB}/blob/main/LICENSE`], ["MIT", HAPPY], ["MIT", VIBETUNNEL]],
];

const PICKS: [name: string, when: string[]][] = [
  [
    "Veynode",
    [
      "You want localhost web previews, Git diffs, simulators or the whole desktop beside your chats",
      "You want several Mac, Windows and Linux computers in one list with no extra VPN",
      "You want zero usage telemetry and a one-command self-hosted gateway",
    ],
  ],
  [
    "Happy Coder",
    [
      "You want native iOS and Android apps from the app stores",
      "You want multiplayer sessions to invite a colleague into a live chat",
      "You prefer an MIT licence and an established mobile companion",
    ],
  ],
  [
    "VibeTunnel",
    [
      "You want your exact terminal (vt claude) in a browser with no chat abstraction",
      "You already have Tailscale or ngrok set up for remote access",
      "You want a lightweight MIT-licensed menu-bar app on macOS",
    ],
  ],
];

/** Read the repositories and docs again, and change the date, before a cell changes. */
export function HappyCoderAlternative() {
  return (
    <main className="wrap" id="topic">
      <h1>Veynode, Happy Coder and VibeTunnel</h1>
      <p className="lead">
        All three are open source and let you steer local coding agents like Claude Code and Codex from your phone or
        another browser using your existing plans. Happy Coder focuses on native encrypted mobile apps and multiplayer.
        VibeTunnel streams your raw terminal straight to a browser. Veynode puts chats beside terminals, Git,{" "}
        <code>localhost</code> previews, phone simulators and the whole desktop of every computer you own.
      </p>
      <p className="soft">
        We make Veynode, so check us: facts about Happy Coder and VibeTunnel link to their repositories and sites, read
        on 28 December 2026.
      </p>

      <h2>Which one to take</h2>
      <div className="picks">
        {PICKS.map(([name, when]) => (
          <div key={name}>
            <h3>{name}</h3>
            <ul>
              {when.map((one) => (
                <li key={one}>{one}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <h2>Side by side</h2>
      <Ways
        label="Veynode, Happy Coder and VibeTunnel compared"
        names={["Veynode", "Happy Coder", "VibeTunnel"]}
        rows={ROWS}
      />
      <p className="note">
        Looking for desktop multi-agent workspaces instead? See{" "}
        <a href="/compare">Veynode compared with Orca and T3 Code</a>.
      </p>

      <h2>What speaks against Veynode today</h2>
      <ul>
        <li>It is newer than Happy Coder and VibeTunnel, with fewer users. Expect bugs and weekly changes.</li>
        <li>There is no app in the App Store or on Google Play: it runs as a web app on your Home Screen.</li>
        <li>There is no multiplayer mode for sharing a session with another person: an account belongs to one user.</li>
        <li>Macs with an Intel processor and Linux without glibc are not supported.</li>
        <li>Its licence is AGPL-3.0 rather than MIT.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={HAPPY_CODER_FAQS} />

      <h2>Try Veynode or report a mistake</h2>
      <p>
        All three tools move fast. If anything in this table is out of date or unfair,{" "}
        <a href={`${GITHUB}/issues`}>open an issue</a> and we will correct it.
      </p>
      <p>
        To try Veynode, open <a href={APP}>app.veynode.com</a>, follow the{" "}
        <a href="/install">step-by-step install guide</a>, or read <a href={GITHUB}>the source</a> and{" "}
        <a href={NPM}>the npm package</a> first.
      </p>
    </main>
  );
}
