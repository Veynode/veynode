import { APP } from "../links";
import { FaqList, type FaqItem } from "../parts/FaqList";
import { Foldable } from "../parts/Foldable";
import { LangBar } from "../parts/LangBar";
import { CHROME_FOLD, SAFARI_FOLD } from "../parts/sources";
import { useText } from "../parts/text";

export const FOLDABLE_FAQS: readonly FaqItem[] = [
  {
    asks: "Does Veynode work on the iPhone Duo?",
    answer:
      "Yes, in Safari or from the Home Screen. Closed it looks as on any iPhone. Open and on its side, the chat and its tabs are beside each other. For the layouts of a half-folded screen, two feature flags of Safari have to be on.",
  },
  {
    asks: "How do I turn on the fold layouts on an iPhone Duo?",
    answer:
      'Open Settings, Apps, Safari, Advanced, Feature Flags, and turn on "Device Posture API" and "Viewport Segments API". Apple has both off by default. They count for web apps on the Home Screen, too.',
  },
  {
    asks: "Which Android foldables does it work on?",
    answer:
      "Those with Chrome 138 or later, which tells a page where the fold is. If each half is too narrow for a page of its own, you keep the phone layout, and dialogs open on the right half.",
  },
  {
    asks: "Do I need an app from a store?",
    answer: "No. Open app.veynode.com in the browser and add it to the Home Screen.",
  },
];

/** In Chinese it is in i18n/zh.ts: a change to one needs the other. What it says of Safari and Chrome: read their pages again. */
export function FoldablePhones() {
  const { open } = useText();
  return (
    <main className="wrap" id="topic">
      <h1>Claude Code and Codex on a foldable phone</h1>
      <p className="lead">
        On an iPhone Duo or an Android foldable, Veynode has the chat on one half of the screen and what the agent works
        on beside it. Fold the phone halfway and nothing you read or press lies on the fold.
      </p>
      <div className="act">
        <a className="btn" href={APP}>
          {open}
        </a>
        <a href="/install">Install</a>
      </div>
      <Foldable pose="book" shows="fold-chat" says="The chat on the left, the page it changed on the right" eager />

      <h2>Half open, like a book</h2>
      <ul>
        <li>
          <b>The chat and its tabs.</b> A web page from localhost, Git, a terminal, files or a simulator has the right
          half.
        </li>
        <li>
          <b>The list and a chat.</b> With no tab open, all your chats are on the left and the one you read is on the
          right.
        </li>
        <li>
          <b>Dialogs stay on one half.</b> So do menus: they open on the half you tapped.
        </li>
      </ul>
      <Foldable pose="book" shows="fold-list" says="All chats on the left, a question from Claude Code on the right" />

      <h2>Half open, like a laptop</h2>
      <div className="beside">
        <div>
          <p>
            Put the phone on a table. In the <a href="/remote-desktop">remote desktop</a> the screen of your computer
            fills the upper half, and the trackpad and the keys are on the lower one.
          </p>
          <p>Pictures and videos are above as well, with their buttons below. Dialogs open below, near your thumbs.</p>
        </div>
        <Foldable pose="laptop" shows="fold-desk" says="A Mac mini above, its trackpad below" />
      </div>

      <h2>Flat or closed</h2>
      <p>
        Open and on its side, the phone shows the chat and its tabs beside each other, and you can drag the line between
        them. Closed, it is the same app as on <a href="/claude-code-on-phone">any other phone</a>.
      </p>

      <h2>What you need</h2>
      <ul>
        <li>
          <b>Android:</b> <a href={CHROME_FOLD}>Chrome 138</a> or later. There is nothing to turn on.
        </li>
        <li>
          <b>iPhone Duo:</b> it works open and closed as it is. For the half-open layouts go to{" "}
          <b>Settings, Apps, Safari, Advanced, Feature Flags</b> and turn on <b>Device Posture API</b> and{" "}
          <b>Viewport Segments API</b>. <a href={SAFARI_FOLD}>Apple calls them a developer preview</a>.
        </li>
        <li>
          <b>Your computer:</b> Veynode on a Mac, Windows or Linux. <a href="/install">Step by step</a>.
        </li>
      </ul>

      <h2>Limits</h2>
      <ul>
        <li>Without the two flags, a half-open iPhone Duo keeps the layout of a flat one.</li>
        <li>On a smaller foldable, where a half is too narrow for a page, chat and tab are not side by side.</li>
        <li>Folded like a laptop, long lists scroll across the fold.</li>
      </ul>

      <h2>Questions</h2>
      <FaqList items={FOLDABLE_FAQS} />
      <LangBar slug="foldable-phones" />
    </main>
  );
}
