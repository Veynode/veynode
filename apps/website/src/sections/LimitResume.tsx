import { Command } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { PhonePicture } from "../parts/PhonePicture";
import { CODEX_ASKED, LIMIT, WAIT } from "../parts/sources";
import { type Row, Ways } from "../parts/Ways";

const CODEX_LIMIT = "https://learn.chatgpt.com/docs/pricing";

const ROWS: Row[] = [
  [
    "Goes on by itself after the reset",
    "Yes, once you switch it on for that chat",
    ["Yes, by default since version 2.1.234", WAIT],
    ["Yes, with a checkbox on the limit card", LIMIT],
    ["We found no such option. It is asked for", CODEX_ASKED],
  ],
  [
    "When the reset is days away",
    "The same switch",
    ["Only if you start the wait yourself", WAIT],
    "The docs do not say",
    "–",
  ],
  [
    "When you close the window",
    "It still waits, in the background",
    ["The wait is over when you exit Claude Code", WAIT],
    "The docs do not say",
    "–",
  ],
  [
    "When the computer slept through the reset",
    "It goes on once the computer is awake",
    ["After more than about 30 minutes of sleep, you press Enter", WAIT],
    "The docs do not say",
    "–",
  ],
  ["How often in a row", "Three times", ["Three times", WAIT], "The docs do not say", "–"],
  [
    "Set it from your phone",
    "Yes",
    ["Not over Remote Control, only at the terminal", WAIT],
    "The docs do not say",
    "–",
  ],
];

export const LIMIT_FAQS: readonly FaqItem[] = [
  {
    asks: "Does Claude Code resume automatically after the limit resets?",
    answer:
      "Yes, since version 2.1.234, in an open terminal session that is signed in with a claude.ai subscription. It does not in background sessions, with claude -p or with an API key. For a limit that resets more than 24 hours from now, you start the wait yourself with /rate-limit-options.",
  },
  {
    asks: "Does Codex resume automatically after the limit resets?",
    answer:
      "We found no option for that in OpenAI's docs on 28 December 2026, and the request for one on GitHub is still open. You can go on by hand with codex resume, wait with a line in the terminal, or switch it on for the chat in Veynode.",
  },
  {
    asks: "Does this get around the usage limit?",
    answer:
      "No. Nothing here gives you more usage. The agent waits until your plan allows more, and then uses the new allowance, also while you are asleep.",
  },
  {
    asks: "How do I turn it off in Claude Code?",
    answer:
      "Press Esc at an empty prompt to cancel one wait. To turn it off for good, open /config and turn off Continue automatically at usage limit.",
  },
  {
    asks: "Does it work with the laptop closed?",
    answer:
      "Not on that laptop: it sleeps, and nothing goes on until it is awake again. On a computer that stays on, it does. See veynode.com/claude-code-laptop-closed.",
    body: (
      <>
        Not on that laptop: it sleeps, and nothing goes on until it is awake again. On a computer that stays on, it
        does. <a href="/claude-code-laptop-closed">What goes on with the lid closed</a>.
      </>
    ),
  },
];

/** What it says of Claude Code and Codex is from their docs, and changes often: read them again before it changes. */
export function LimitResume() {
  return (
    <main className="wrap" id="topic">
      <h1>Auto-resume Claude Code and Codex after a usage limit</h1>
      <p className="lead">
        Claude Code can do it by itself: since version 2.1.234 it waits in the open terminal and goes on when the limit
        resets. In Codex we found no such option. In Veynode it is one switch for both, which you can also set from your
        phone, and no window has to stay open.
      </p>
      <p className="soft">
        We make Veynode. What we say about the others is from <a href={WAIT}>Anthropic's</a> and{" "}
        <a href={CODEX_LIMIT}>OpenAI's</a> docs, read on 28 December 2026.
      </p>

      <h2>What goes on by itself</h2>
      <Ways
        label="What goes on by itself after a usage limit"
        names={["Veynode", "Claude Code in a terminal", "Claude Desktop", "Codex CLI"]}
        rows={ROWS}
      />

      <h2>In Claude Code</h2>
      <ol>
        <li>
          Update it with <code>claude update</code>. <code>claude --version</code> has to say 2.1.234 or later.
        </li>
        <li>
          In <code>/config</code>, leave <b>Continue automatically at usage limit</b> on.
        </li>
        <li>
          Leave the session open. Under the prompt it says when it goes on, such as{" "}
          <b>Continuing automatically at 3:45pm</b>.
        </li>
        <li>
          If it does not say that, run <code>/rate-limit-options</code> and pick{" "}
          <b>Wait here, then continue automatically</b>.
        </li>
      </ol>

      <h2>When Claude Code does not continue</h2>
      <ul>
        <li>
          <b>You closed the terminal.</b> The wait does not start again with <code>claude --resume</code>. Send a prompt
          to go on.
        </li>
        <li>
          <b>It is a background session or claude -p.</b> There is no waiting in these.
        </li>
        <li>
          <b>You started it over Remote Control.</b> Somebody has to run <code>/rate-limit-options</code> at that
          terminal.
        </li>
        <li>
          <b>It is the weekly limit.</b> When the reset is more than 24 hours away, start the wait yourself.
        </li>
        <li>
          <b>The computer slept.</b> If it says <b>Your usage limit has reset</b>, press Enter.
        </li>
        <li>
          <b>It waits for a permission.</b> It still asks as before, and stops there until you answer.
        </li>
        <li>
          <b>It reached the limit three times in a row.</b> Then it stops, until you send a prompt.
        </li>
        <li>
          <b>You use an API key.</b> There is no reset to wait for: you pay for each request.
        </li>
      </ul>

      <h2>In Codex, without Veynode</h2>
      <p>
        See when the limit resets with <code>/status</code>, and go on then with <code>codex resume --last</code>. Or
        leave a line that waits. This one, for a Mac, waits three hours and then goes on with the last session in this
        folder:
      </p>
      <Command text={"caffeinate -i sh -c 'sleep 10800; codex exec resume --last \"Continue\"'"} />
      <p>
        It runs without asking you anything, with the rights that <code>codex exec</code> has in your settings. Look at
        those first.
      </p>

      <h2>In Veynode</h2>
      <div className="beside">
        <div>
          <ol>
            <li>
              <a href="/install">Install Veynode</a> on the computer with Claude Code or Codex, and start a chat there.
            </li>
            <li>
              When the agent reaches a limit, a card in the chat says when it resets. Switch on <b>Continue at</b> with
              that time. It is off until you do.
            </li>
            <li>
              To say something else than to go on, write it, and choose <b>Send later</b> and{" "}
              <b>When the limit resets</b> in the + menu.
            </li>
            <li>Close the page if you like. Veynode waits in the background, and sends it when the time has come.</li>
          </ol>
          <p>
            From a phone it is the same card. <a href="/claude-code-on-phone">Claude Code from your phone</a>, and{" "}
            <a href="/codex-from-phone">Codex</a>.
          </p>
        </div>
        <PhonePicture shows="home" says="Claude Code and Codex on all your computers, in one list" />
      </div>

      <h2>What does not work, or not well</h2>
      <ul>
        <li>The switch is only there when the agent says when its limit resets. Not every agent does.</li>
        <li>The computer has to be on and awake at that time. If it is not, the agent goes on once it is.</li>
        <li>An agent that asks for a permission in the night waits for you, here too.</li>
        <li>Expect bugs, and changes from week to week.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={LIMIT_FAQS} />
      <LangBar slug="claude-code-auto-resume-after-limit" />
    </main>
  );
}
