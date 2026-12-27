import { APP } from "../links";
import { Command, SHELL_LINE } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import { CHATGPT_REMOTE, CHATGPT_SSH, CLAUDE_SETUP, CLAUDE_SSH, CODEX_HEADLESS, RC, RC_LIMITS } from "../parts/sources";
import { type Row, Ways } from "../parts/Ways";

const ROWS: Row[] = [
  [
    "Agents",
    "Claude Code, Codex, OpenCode and more, in one list",
    "Any that runs in a terminal",
    "Claude Code",
    "Codex",
  ],
  [
    "From your phone",
    "Yes, in the browser",
    "With an SSH app, in a terminal",
    ["Yes, with Remote Control", RC],
    ["Only through a Mac or Windows PC that has the ChatGPT app open", CHATGPT_REMOTE],
  ],
  [
    "When you disconnect",
    "It goes on",
    "It goes on, inside tmux",
    ["It goes on. Start Remote Control inside tmux", RC_LIMITS],
    "The guide does not say",
  ],
  [
    "Ports and VPN",
    "None to open",
    "SSH has to reach the server",
    ["None for Remote Control. SSH for Claude Desktop", RC],
    ["SSH has to reach the server", CHATGPT_SSH],
  ],
  [
    "Pasting a picture",
    "Yes, into the message",
    "Often fails: the server does not have your clipboard",
    "Yes, in the Claude app",
    "The guide does not say",
  ],
];

export const SERVER_FAQS: readonly FaqItem[] = [
  {
    asks: "Can I use Codex on a Linux server from my phone, without a Mac or PC in between?",
    answer:
      "With Veynode, yes: it runs on the server, and you open it in the phone's browser. The ChatGPT app on a phone connects to a Mac or Windows computer, and that computer can reach the server over SSH. OpenAI's support confirmed in October 2026 that there is no direct connection.",
  },
  {
    asks: "How much memory does the server need?",
    answer:
      "Anthropic asks for 4 GB or more for Claude Code, on x64 or ARM64. Your own builds and tests come on top of that.",
  },
  {
    asks: "Does Claude Code stop when my SSH connection drops?",
    answer:
      "In a plain SSH session, yes: it ends with the terminal. Start it inside tmux or screen, or in Veynode, which runs in the background.",
  },
  {
    asks: "How do I sign in on a server without a browser?",
    answer:
      "Claude Code shows an address to open on any device, and takes the code that you get there. For Codex, run codex login --device-auth. Device codes have to be switched on in the security settings of your ChatGPT account first.",
  },
  {
    asks: "Do I need a VPS?",
    answer:
      "No. Any computer that stays on will do, such as an old laptop with Linux or a Mac mini. A rented server is only the one that you do not have to keep at home.",
  },
];

/** What it says of the others is from their docs: read them again before it changes. */
export function OnServer() {
  return (
    <main className="wrap" id="topic">
      <h1>Claude Code and Codex on a server, from your laptop or phone</h1>
      <p className="lead">
        If you like terminals, SSH and tmux are enough. For Claude Code alone, Anthropic's Remote Control also works on
        a server. For Codex, OpenAI's phone app needs a Mac or a Windows computer in between. Veynode runs on the server
        itself, with both agents, and you open it in any browser.
      </p>
      <p className="soft">
        We make Veynode. What we say about the others is from <a href={RC}>Anthropic's</a> and{" "}
        <a href={CHATGPT_REMOTE}>OpenAI's</a> docs, read on 28 December 2026.
      </p>

      <h2>Four ways to do it</h2>
      <Ways
        label="Four ways to use coding agents on a server"
        names={["Veynode", "SSH and tmux", "Claude Code's own ways", "ChatGPT app over SSH"]}
        rows={ROWS}
      />

      <h2>With Veynode</h2>
      <div className="beside">
        <div>
          <ol>
            <li>
              On the server, install the Claude Code or Codex CLI, and sign in to it. For Codex without a browser, that
              is <code>codex login --device-auth</code>.
            </li>
            <li>
              Still over SSH, run this:
              <Command text={SHELL_LINE} />
            </li>
            <li>
              Then run <code>vn login</code>. It shows a page to open on any device, where you make a free account and
              add the server.
            </li>
            <li>
              Open <a href={APP}>app.veynode.com</a> on your laptop or phone. Press New, and choose the server, the
              folder and the agent.
            </li>
          </ol>
          <p>
            Now you can close the SSH connection. If Veynode says that it ends when you log out, run the line with{" "}
            <code>loginctl</code> that it shows, once. Beside each chat are Git, terminals, files and the web pages on
            the server's <code>localhost</code>.
          </p>
        </div>
        <PhonePicture shows="home" says="A server and two other computers in one list" />
      </div>

      <h2>With SSH and tmux</h2>
      <ol>
        <li>
          Connect to the server, and open a session that stays:
          <Command text="tmux new -s work" />
        </li>
        <li>
          Start <code>claude</code> or <code>codex</code> in it. To leave it running, press <b>Ctrl+B</b> and then{" "}
          <b>D</b>.
        </li>
        <li>
          Come back later, also from a phone with an SSH app:
          <Command text="tmux attach -t work" />
        </li>
      </ol>
      <p>
        For Claude Code in Anthropic's app, run <code>claude remote-control</code> inside that tmux session.{" "}
        <a href={CLAUDE_SSH}>Claude Desktop</a> can also start sessions on a server over SSH.
      </p>

      <h2>When pasting a picture over SSH does not work</h2>
      <p>
        Ctrl+V asks for the clipboard of the computer that Claude Code runs on. Over SSH that is the server, and your
        screenshot is on your laptop. Two ways around it:
      </p>
      <ul>
        <li>
          <b>Copy the file over, and name it.</b> Run <code>scp shot.png you@server:/tmp/</code> on your laptop, and
          then write <code>/tmp/shot.png</code> in your message.
        </li>
        <li>
          <b>Write from a browser or an app.</b> In Veynode you paste the picture into the message, and it goes to the
          server with it. From a phone you can add a photo.
        </li>
      </ul>

      <h2>When the ChatGPT app does not connect to Codex over SSH</h2>
      <p>
        From <a href={CHATGPT_SSH}>OpenAI's guide</a>, in this order:
      </p>
      <ul>
        <li>
          <b>SSH itself.</b> <code>ssh devbox</code> has to work in a terminal on the computer with the app.
        </li>
        <li>
          <b>The name.</b> The server needs an entry of its own in <code>~/.ssh/config</code>. Entries with a pattern,
          such as <code>*.example.com</code>, are left out.
        </li>
        <li>
          <b>Codex on the server.</b> It has to be installed and signed in there, and <code>codex</code> has to be on
          the <code>PATH</code> of the login shell.
        </li>
      </ul>

      <h2>Before you leave an agent alone on a server</h2>
      <ul>
        <li>Give it a user of its own, not root, and only the keys that the work needs.</li>
        <li>Let SSH take keys only, not passwords.</li>
        <li>Push often. Git is your way back when an agent breaks something.</li>
      </ul>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>
          Veynode needs Linux with glibc, such as Ubuntu, Debian or Fedora. Alpine does not work, though{" "}
          <a href={CLAUDE_SETUP}>Claude Code itself</a> runs there.
        </li>
        <li>
          A server without a desktop has no screen to show or to use. Chats, terminals, Git and web pages all work.
        </li>
        <li>Veynode has no app in the App Store or on Google Play. It is a web app.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={SERVER_FAQS} />
      <p>
        See also: <a href="/several-computers">going on with a chat on another computer</a>, and{" "}
        <a href={CODEX_HEADLESS}>OpenAI on signing in without a browser</a>.
      </p>
      <LangBar slug="claude-code-codex-on-server" />
    </main>
  );
}
