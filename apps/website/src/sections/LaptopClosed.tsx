import { APP } from "../links";
import { Command, SHELL_LINE } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import { AGENTS, CLOUD } from "../parts/sources";
import { type Row, Ways } from "../parts/Ways";

const DESKTOP_TASKS = "https://code.claude.com/docs/en/desktop-scheduled-tasks";
const CLOUD_TASKS = "https://code.claude.com/docs/en/routines";
const CODEX_CLOUD = "https://learn.chatgpt.com/docs/cloud";
const CODEX_REMOTE = "https://learn.chatgpt.com/docs/remote-connections";
const CODEX_TASKS = "https://learn.chatgpt.com/docs/automations";
const APPLE = "https://support.apple.com/en-us/102501";
const LOGIND = "https://manpages.debian.org/testing/systemd/logind.conf.5.en.html";

const ROWS: Row[] = [
  [
    "You close the terminal or the page",
    "It goes on",
    ["It ends", AGENTS],
    ["It goes on", AGENTS],
    ["It goes on", CLOUD],
  ],
  [
    "You close the laptop",
    "It stands still until the laptop is awake",
    "It stands still until the laptop is awake",
    ["It stands still until the laptop is awake", AGENTS],
    ["It goes on", CLOUD],
  ],
  ["You shut the computer down", "It stops. The chat is kept", "It ends", ["It stops", AGENTS], ["It goes on", CLOUD]],
  [
    "Where it works",
    "On your computer, with its files and programs",
    "On your computer",
    "On your computer",
    ["On Anthropic's servers, with a copy from GitHub", CLOUD],
  ],
  ["Agents", "Claude Code, Codex, OpenCode and more", "Claude Code", "Claude Code", "Claude Code"],
];

export const LID_FAQS: readonly FaqItem[] = [
  {
    asks: "Does Claude Code keep running when I close my laptop?",
    answer:
      "Not on that laptop: with the lid closed it goes to sleep, and Claude Code stands still until it wakes. A cloud session goes on, and so does Claude Code on another computer that stays on.",
  },
  {
    asks: "Does Codex keep running when I close my laptop?",
    answer:
      "Locally it does not, for the same reason. OpenAI says that a cloud task can keep working while your computer is asleep. The Codex CLI on another computer that stays on goes on too.",
  },
  {
    asks: "Does caffeinate work with the lid closed?",
    answer:
      "No. caffeinate -i stops a Mac from falling asleep because nobody uses it. Closing the lid still puts it to sleep.",
  },
  {
    asks: "Does it keep running when only the screen is locked?",
    answer: "Yes, as long as the computer does not go to sleep. A screen that is locked or off does not stop an agent.",
  },
  {
    asks: "How do I run Claude Code 24/7?",
    answer:
      "On a computer that is always on, such as a Mac mini, an old PC with Linux or a rented server. Install the agent and Veynode there, and use it from your laptop or phone. Your plan's usage limits stay the same. See veynode.com/mac-mini-server.",
    body: (
      <>
        On a computer that is always on, such as <a href="/mac-mini-server">a Mac mini</a>, an old PC with Linux or a
        rented server. Install the agent and Veynode there, and use it from your laptop or phone. Your plan's usage
        limits stay the same, but it can <a href="/claude-code-auto-resume-after-limit">go on after each reset</a>.
      </>
    ),
  },
];

/** What it says of the others is from their docs: read them again before it changes. */
export function LaptopClosed() {
  return (
    <main className="wrap" id="topic">
      <h1>Does Claude Code keep running when you close the laptop?</h1>
      <p className="lead">
        No, not on that laptop. Unless you have set it not to, a closed laptop sleeps, and Claude Code or Codex stands
        still until it wakes. To close it and have the work go on, run the agent somewhere that stays on: in the cloud,
        or on another computer of yours that you reach from the laptop and the phone.
      </p>
      <p className="soft">
        We make Veynode, which is for the second of these. What we say about the others is from their docs, read on 28
        December 2026.
      </p>

      <h2>What happens when you close what</h2>
      <Ways
        label="What an agent does when the terminal, the laptop or the computer is closed"
        names={["Veynode", "claude in a terminal", "claude --bg", "Claude Code in the cloud"]}
        rows={ROWS}
      />
      <p>
        For Codex, OpenAI has a cloud too: a task there <a href={CODEX_CLOUD}>can keep working</a> while your computer
        is asleep.
      </p>

      <h2>In the cloud</h2>
      <p>
        Take it when the project is on GitHub and needs nothing from your computer. Start one in the browser at{" "}
        <a href="https://claude.ai/code">claude.ai/code</a>. It has a fresh copy of the repository, not your local
        files, databases or changes that you have not pushed, and it counts toward the usage limits of your plan.
      </p>

      <h2>On a computer that stays on, with Veynode</h2>
      <div className="beside">
        <div>
          <p>
            Take this when the work needs your own files, programs or sign-ins, or when you use more than Claude Code. A
            Mac mini, an old PC with Linux or a rented server will do.
          </p>
          <ol>
            <li>Install Claude Code or Codex on that computer, and sign in to it there.</li>
            <li>
              On a Mac or on Linux, also over SSH, run this and then <code>vn login</code>:
              <Command text={SHELL_LINE} />
              On Windows, get Veynode from the Microsoft Store. <a href="/install">Step by step</a>.
            </li>
            <li>
              Open <a href={APP}>app.veynode.com</a> on the laptop, and start a chat on that computer.
            </li>
            <li>
              Close the laptop. The agent goes on, and you find the same chat on the phone.{" "}
              <a href="/claude-code-on-phone">How to set up the phone</a>.
            </li>
          </ol>
          <p>
            Veynode runs there in the background, and holds off sleep while an agent works. In Settings, Computers,{" "}
            <b>Prevent sleep</b> can also be <b>Always</b>.
          </p>
        </div>
        <PhonePicture shows="home" says="The chats of all your computers, also of the one that stays on" />
      </div>

      <h2>On the same laptop</h2>
      <p>If there is no other computer, keep this one awake. Leave it on a desk, not in a bag: it gets warm.</p>
      <ul>
        <li>
          <b>Any laptop, with the lid open.</b> Leave it plugged in. Veynode holds off sleep while an agent works. For a
          terminal on a Mac, start it like this:
          <Command text="caffeinate -i claude" />
        </li>
        <li>
          <b>A MacBook, with the lid closed.</b> Connect it to power, an external display, a keyboard and a mouse.{" "}
          <a href={APPLE}>Apple's guide</a>.
        </li>
        <li>
          <b>Windows.</b> In the Control Panel, open <b>Power Options</b>, <b>Choose what closing the lid does</b>, and
          set <b>Plugged in</b> to <b>Do nothing</b>.
        </li>
        <li>
          <b>Linux with systemd.</b> Set <code>HandleLidSwitch=ignore</code> in <a href={LOGIND}>logind.conf</a> and
          restart. A desktop such as GNOME or KDE can have a setting of its own besides.
        </li>
      </ul>

      <h2>Work at a set time</h2>
      <p>
        A task for every night has the same question behind it: which computer is awake then? In Claude Desktop, a local
        task <a href={DESKTOP_TASKS}>runs only while the app is open and the computer is awake</a>, and{" "}
        <a href={CLOUD_TASKS}>one in the cloud</a> runs also when it is off. A scheduled task of Codex that needs local
        files wants <a href={CODEX_TASKS}>the computer on and the app running</a>. In Veynode, under Scheduled, you
        choose the computer, the folder and the agent. A time that the computer slept through is made up for once, when
        it is back.
      </p>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>
          Veynode cannot keep a closed laptop awake, and cannot wake a computer that sleeps. The ChatGPT app for Codex{" "}
          <a href={CODEX_REMOTE}>needs the computer awake</a> as well.
        </li>
        <li>An agent that asks for a permission waits until you answer. The phone can tell you.</li>
        <li>On a Mac that restarted, somebody has to log in once before Veynode runs again.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={LID_FAQS} />
      <LangBar slug="claude-code-laptop-closed" />
    </main>
  );
}
