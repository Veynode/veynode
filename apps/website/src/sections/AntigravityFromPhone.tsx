import { APP } from "../links";
import { Command, SHELL_LINE } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import { AG_CLOUD, AG_MOBILE, AG_REMOTE } from "../parts/sources";
import { type Row, Ways } from "../parts/Ways";

const ROWS: Row[] = [
  [
    "Phones",
    "iPhone and Android, in the browser",
    ["Android 14, iOS 26 or later", AG_MOBILE],
    ["Any with a browser", AG_REMOTE],
  ],
  [
    "In the EU, the UK and Switzerland",
    "Yes",
    ["The app is not offered there", AG_MOBILE],
    ["Google says that the web is supported there", AG_MOBILE],
  ],
  [
    "What the computer needs",
    "Veynode and the Antigravity CLI",
    ["The Antigravity app or CLI, with Remote Control on", AG_REMOTE],
    ["The same", AG_REMOTE],
  ],
  [
    "What has to stay open",
    "Nothing: Veynode runs in the background",
    ["The app or the terminal. Nothing with agy remote-control start", AG_REMOTE],
    ["The same", AG_REMOTE],
  ],
  [
    "It tells you when it waits",
    "Yes, from the Home Screen",
    ["Yes", AG_REMOTE],
    ["Yes, from the Home Screen", AG_REMOTE],
  ],
  ["Other agents", "Claude Code, Codex, OpenCode and more, in the same list", "Antigravity only", "Antigravity only"],
  ["Agents in the cloud", "No", ["Yes, Remote Agents", AG_CLOUD], ["Yes, Remote Agents", AG_CLOUD]],
  [
    "Files, terminal and Git on the phone",
    "Yes, beside the chat",
    ["No. It shows the changes in the code", AG_MOBILE],
    "The docs do not say",
  ],
  ["The computer's whole screen", ["Yes", "/remote-desktop"], "The docs do not say", "The docs do not say"],
];

export const ANTIGRAVITY_FAQS: readonly FaqItem[] = [
  {
    asks: "What is Remote Control in Antigravity?",
    answer:
      "Google's own way to go on with an Antigravity session from another device. Your files and tools stay on your computer, and you follow the agent, answer it and approve what it asks from Antigravity Mobile or a browser. The computer has to be on and awake.",
  },
  {
    asks: "Is there an Antigravity app for iPhone and Android?",
    answer:
      "Yes, Antigravity Mobile, since December 2026. It needs Android 14 or iOS 26, and Google does not offer it in the European Economic Area, the United Kingdom and Switzerland.",
  },
  {
    asks: "How do I use Antigravity from my phone in Europe?",
    answer:
      "In the browser. Turn on Remote Control on the computer and open Google's Remote Control dashboard on the phone, or run the Antigravity CLI in Veynode. Neither needs an app from a store.",
  },
  {
    asks: "Why does my computer not appear in Remote Control?",
    answer:
      "Check that Enable Remote Control is on, that the computer is online and not asleep, and that both use the same Google Account. If you started it with /remote-control in a terminal, it is gone once that terminal is closed. agy remote-control start stays. With a work account, an administrator has to turn Remote Control on first.",
  },
  {
    asks: "Can I control Antigravity on a Linux server from my phone?",
    answer:
      "Yes. Google's way is agy remote-control start, which on Linux starts at boot. In Veynode, install the Antigravity CLI and Veynode on the server. Neither needs a desktop there.",
  },
  {
    asks: "Does Veynode use my Google plan?",
    answer:
      "Yes. Veynode runs the Antigravity CLI that you have installed, with its own sign-in. The limits of your plan stay the same.",
  },
];

/** What it says of Antigravity is from Google's docs, and its app is new: read them again before it changes. */
export function AntigravityFromPhone() {
  return (
    <main className="wrap" id="topic">
      <h1>Antigravity remote control from your phone</h1>
      <p className="lead">
        If you only use Google Antigravity, take Google's own app, Antigravity Mobile. It is not offered in the EU, the
        UK and Switzerland: there, use Google's Remote Control in the browser. Take Veynode to have Antigravity in one
        list with Claude Code and Codex, and the whole screen of the computer on the phone.
      </p>
      <p className="soft">
        We make Veynode. What we say about Antigravity is from <a href={AG_REMOTE}>Google's docs</a>, read on 2 January
        2027.
      </p>

      <h2>The three ways</h2>
      <Ways
        label="Three ways to control Antigravity from a phone"
        names={["Veynode", "Antigravity Mobile", "Remote Control in the browser"]}
        rows={ROWS}
      />

      <h2>With Google's Remote Control</h2>
      <ol>
        <li>
          In the Antigravity app on the computer, open <b>Settings, Environments</b> and turn on{" "}
          <b>Enable Remote Control</b>.
        </li>
        <li>
          Scan the QR code there with Antigravity Mobile. Without the app, open the Remote Control dashboard in the
          phone's browser, with the same Google Account. <a href={AG_REMOTE}>Google's guide</a> has the link.
        </li>
        <li>
          With the CLI alone, type <code>/remote-control</code> in a session. To reach the computer also when no
          terminal is open, run this once:
          <Command text="agy remote-control start" />
        </li>
      </ol>

      <h2>With Veynode</h2>
      <div className="beside">
        <div>
          <ol>
            <li>
              Install the Antigravity CLI on the computer, and sign in with <code>agy login</code>.
            </li>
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
            <li>Press New, and choose the computer, the folder and Antigravity.</li>
          </ol>
          <p>
            Your code stays on that computer, and what your devices say to each other{" "}
            <a href="/privacy">is encrypted from end to end</a>. <a href="/claude-code-on-phone">Claude Code</a> and{" "}
            <a href="/codex-from-phone">Codex</a> work the same way.
          </p>
        </div>
        <PhonePicture shows="home" says="The agents of all your computers, in one list" />
      </div>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>
          Veynode runs the Antigravity CLI, not the Antigravity app or its editor. Remote Agents in Google's cloud are
          not in it.
        </li>
        <li>
          The computer has to be on and awake. <a href="/claude-code-laptop-closed">A closed laptop sleeps</a>.
        </li>
        <li>Veynode has no app in the App Store or on Google Play. It is a web app.</li>
        <li>Macs with an Intel processor are not supported.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={ANTIGRAVITY_FAQS} />
      <LangBar slug="antigravity-from-phone" />
    </main>
  );
}
