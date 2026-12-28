import { APP } from "../links";
import { Command } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { LangBar } from "../parts/LangBar";
import { type Row, Ways } from "../parts/Ways";

const REMOTE_CONTROL = "https://code.claude.com/docs/en/remote-control";

const ROWS: Row[] = [
  [
    "When you close the terminal",
    "The agents go on",
    ["The session goes offline", `${REMOTE_CONTROL}#limitations`],
    "They go on inside tmux",
  ],
  ["With an API key", "Yes", ["No", `${REMOTE_CONTROL}#requirements`], "Yes"],
  ["Codex and other agents", "Yes", "Claude Code only", "Yes"],
  ["While the computer sleeps", "Not reachable", "Not reachable", "Not reachable"],
  ["On the phone", "Web app on the Home Screen", "The Claude app, or a browser", "An app for SSH"],
];

export const REMOTE_CONTROL_FAQS: readonly FaqItem[] = [
  {
    asks: "How do I reconnect Claude Code Remote Control?",
    answer:
      "In an open session, run /remote-control again. If you stopped the server, claude remote-control --continue brings its session back for about four hours.",
  },
  {
    asks: "Does Remote Control work with an API key?",
    answer:
      "No. Anthropic's docs say that it needs a Pro, Max, Ultra, Team or Enterprise plan. To use Claude Code from a phone with an API key, take Veynode, or SSH with tmux.",
  },
  {
    asks: "Can I have it on in every session?",
    answer:
      "Yes. Run /config and set Enable Remote Control for all sessions to on. Each session still ends when its terminal closes.",
  },
];

/** The messages and what helps are from Anthropic's docs: read them again before it changes. */
export function RemoteControlFix() {
  return (
    <main className="wrap" id="topic">
      <h1>Claude Code Remote Control not working</h1>
      <p className="lead">
        Update Claude Code first, open the session again, and start Remote Control in it. If that does not help, look
        for your message below. Most often the terminal was closed, the computer went to sleep, or Claude Code is signed
        in with an API key.
      </p>
      <Command text="claude update && claude --continue" />
      <p>
        Then type <code>/remote-control</code>. <code>claude doctor</code> says whether your account may use it.
      </p>
      <p className="soft">
        We make Veynode, another way to do this. What we say about Remote Control is from{" "}
        <a href={`${REMOTE_CONTROL}#troubleshooting`}>Anthropic's docs</a>, read on 28 December 2026.
      </p>

      <h2>It keeps disconnecting</h2>
      <ul>
        <li>
          <b>The terminal was closed.</b> Remote Control lasts as long as the <code>claude</code> that runs on the
          computer. On a server, start it inside <code>tmux</code>, so that it outlives your SSH connection.
        </li>
        <li>
          <b>The computer slept, or lost its network.</b> An ordinary session connects again by itself once the computer
          is back. The server that <code>claude remote-control</code> starts gives up after about 10 minutes without a
          network. Bring it back with <code>claude remote-control --continue</code>, within about four hours.
        </li>
        <li>
          <b>The Mac goes to sleep.</b> Leave it plugged in, with the lid open, and start Claude Code like this:
          <Command text="caffeinate -s claude" />
        </li>
      </ul>

      <h2>It does not start: what the message means</h2>
      <ul>
        <li>
          <b>Remote Control requires claude.ai subscription auth.</b> Claude Code uses an API key. Take away{" "}
          <code>ANTHROPIC_API_KEY</code>, <code>ANTHROPIC_AUTH_TOKEN</code> or <code>apiKeyHelper</code>, run{" "}
          <code>claude auth login</code>, and start it again.
        </li>
        <li>
          <b>Remote Control requires a full-scope login token.</b> A token of <code>claude setup-token</code> is not
          enough. Take away <code>CLAUDE_CODE_OAUTH_TOKEN</code>, and run <code>claude auth login</code>.
        </li>
        <li>
          <b>Remote Control isn't enabled for this account.</b> What it remembers of your account is old. Run{" "}
          <code>claude auth logout</code>, then <code>claude auth login</code>.
        </li>
        <li>
          <b>Remote Control is disabled by your organization's policy.</b> On Team and Enterprise plans it is off until
          an Owner switches it on in the admin settings. If you meant to use a plan of your own, <code>/status</code>{" "}
          says where you are signed in.
        </li>
        <li>
          <b>Remote Control requires feature-flag evaluation.</b> Take away{" "}
          <code>CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC</code>, <code>CLAUDE_CODE_DISABLE_FEATURE_FLAGS</code> or{" "}
          <code>DISABLE_GROWTHBOOK</code>.
        </li>
        <li>
          <b>Remote Control is only available when using Claude via api.anthropic.com.</b> It does not work through
          Amazon Bedrock, Google Cloud, Microsoft Foundry or an <code>ANTHROPIC_BASE_URL</code> of your own.
        </li>
        <li>
          <b>Remote credentials fetch failed.</b> A firewall or a proxy may block port 443 to the Anthropic API.
        </li>
      </ul>

      <h2>No notifications on the phone</h2>
      <p>
        Sign in to the Claude app with the same account, and switch on the push notifications in <code>/config</code>.
        If it says <b>No mobile registered</b>, open the Claude app on the phone once.
      </p>

      <h2>If it does not suit how you work</h2>
      <p>
        Remote Control is made for a session that is open in a terminal, with a Claude plan. If you use an API key, want
        to close the terminal, or use Codex as well, another way fits better.
      </p>
      <Ways
        label="Veynode, Remote Control, and SSH with tmux"
        names={["Veynode", "Remote Control", "SSH and tmux"]}
        rows={ROWS}
      />
      <p>
        Veynode runs in the background on your computer and uses the Claude Code you have there, with its sign-in. It is
        free and open source. <a href={APP}>Open Veynode</a>, or read{" "}
        <a href="/claude-code-on-phone">how to set up each of the three</a>. It cannot wake a sleeping computer either,
        but it keeps one awake while an agent works.
      </p>

      <h2>Questions</h2>
      <FaqList items={REMOTE_CONTROL_FAQS} />
      <LangBar slug="claude-code-remote-control-not-working" />
    </main>
  );
}
