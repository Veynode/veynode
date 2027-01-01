import { GITHUB } from "../links";
import { Code } from "../parts/Code";
import { Command } from "../parts/Command";
import { FaqList, type FaqItem } from "../parts/FaqList";

const CHROME = "https://developer.chrome.com/blog/viewport-resize-behavior";
const SAFARI = "https://webkit.org/blog/18661/webkit-features-for-safari-27-3/";
const WIDGET = "https://bugs.webkit.org/show_bug.cgi?id=259770";
const INSETS = "https://developer.chrome.com/docs/web-platform/virtual-keyboard";
const SOURCE = `${GITHUB}/tree/main/packages/keyboard`;
/** All of the page that the pictures show, on the phone of whoever reads this. */
const DEMO = "/keyboard/chat";

const FILMS = [
  ["without", "Nothing done", "The window is pushed up. The title bar is gone until the keyboard is."],
  [
    "short",
    "A few lines of visualViewport",
    "The page is cut to size too early: the title bar drops, and the last messages are out of sight.",
  ],
  [
    "word",
    "The line for iOS 27.3",
    "The page gets shorter and is pushed up as well: no title bar, and a gap between the field and the keyboard.",
  ],
  ["with", "@veynode/keyboard", "The title bar stays, the field goes with the keyboard, the last message is there."],
] as const;

const SHORT = `const app = document.querySelector("#app");
const view = window.visualViewport;

function fit() {
  app.style.height = \`\${view.height}px\`;
  window.scrollTo(0, 0); // undo the pan
}
view.addEventListener("resize", fit);
view.addEventListener("scroll", fit);`;

const WORD = `<meta name="viewport" content="
  width=device-width,
  initial-scale=1,
  interactive-widget=resizes-content
">`;

const INSTALLED = `import { installKeyboard } from "@veynode/keyboard";

installKeyboard();`;

const REACT = [
  'import { useEffect } from "react";',
  'import { installKeyboard } from "@veynode/keyboard";',
  "",
  "function App() {",
  "  useEffect(() => installKeyboard(), []);",
  "  // …",
  "}",
].join("\n");

const LAYOUT = `<div id="app">
  <div id="messages" data-keyboard-scroll="end">…</div>
  <form>…</form>
</div>

<style>
  #app {
    display: flex;
    flex-direction: column;
    height: calc(100dvh - var(--keyboard-inset, 0px));
  }
  #messages { flex: 1; min-height: 0; overflow-y: auto; }
  input, textarea { font-size: max(16px, 1em); }
</style>`;

export const KEYBOARD_FAQS: readonly FaqItem[] = [
  {
    asks: "Why does 100dvh not change when the keyboard opens?",
    answer:
      "dvh follows the bars of the browser, not the keyboard. On an iPhone the keyboard makes only the visual viewport smaller, and no CSS length tells of that. Take the height from window.visualViewport, or from a library that does.",
  },
  {
    asks: "Is interactive-widget=resizes-content enough?",
    answer:
      "In Chrome on Android, yes: the page itself gets shorter. On an iPhone, Safari does not know it before iOS 27.3. In iOS 27.3 it is enough for a page that scrolls as a whole, after a jump of about 0.4 seconds. In a chat with a list of its own the title bar went out of sight and the field stood 98 px too high, as we measured it. @veynode/keyboard sets it on Android only.",
    body: (
      <>
        <a href={CHROME}>In Chrome on Android</a>, yes: the page itself gets shorter. On an iPhone, Safari{" "}
        <a href={WIDGET}>does not know it</a> before iOS 27.3. In iOS 27.3 it is enough for a page that scrolls as a
        whole, after a jump of about 0.4 seconds. In a chat with a list of its own the title bar went out of sight and
        the field stood 98 px too high, as we measured it. <code>@veynode/keyboard</code> sets it on Android only.
      </>
    ),
  },
  {
    asks: "What about env(keyboard-inset-height)?",
    answer:
      "It belongs to the VirtualKeyboard API, which Chromium has and Safari does not. It does nothing on an iPhone.",
    body: (
      <>
        It belongs to the <a href={INSETS}>VirtualKeyboard API</a>, which Chromium has and Safari does not. It does
        nothing on an iPhone.
      </>
    ),
  },
  {
    asks: "How do I keep the keyboard open when somebody taps Send?",
    answer:
      "Call preventDefault() in the mousedown of the button: the field then keeps the focus, and click still fires. In pointerdown alone it does not help on iOS 27.3.",
    body: (
      <>
        Call <code>preventDefault()</code> in the <code>mousedown</code> of the button: the field then keeps the focus,
        and <code>click</code> still fires. In <code>pointerdown</code> alone it does not help on iOS 27.3.
      </>
    ),
  },
  {
    asks: "Why does the page zoom in when I tap a field?",
    answer: "Its text is smaller than 16 px. iOS zooms in on such a field and does not zoom back by itself.",
  },
];

/** The films are of the demo in packages/keyboard on iOS 27.3, all four with the same taps. */
export function Keyboard() {
  return (
    <main className="wrap" id="topic">
      <h1>The iPhone keyboard covers your input. How to fix it</h1>
      <p className="lead">
        On an iPhone, Safari lays the keyboard over a web page. The page does not get shorter: <code>100dvh</code> stays
        as it is, and the whole window is pushed up instead, title bar and all. A few lines with{" "}
        <code>visualViewport</code> repair the end of it, but not the way there. <code>@veynode/keyboard</code> has the
        page move with the keyboard, as in a native app.
      </p>
      <p className="soft">We make it, for our own app. It is free, under the MIT licence, and needs no framework.</p>

      <h2>The same chat, four times</h2>
      <div className="films">
        {FILMS.map(([name, title, says]) => (
          <figure key={name}>
            <video
              src={`/pictures/keyboard/${name}.mp4`}
              poster={`/pictures/keyboard/${name}.jpg`}
              width="480"
              height="1044"
              aria-label={`${title}. ${says}`}
              autoPlay
              muted
              loop
              playsInline
              controls
            />
            <figcaption>
              <b>{title}</b>
              {says}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="soft">
        Filmed in the simulator of an iPhone 18 Pro, iOS 27.3, on 30 December 2026. We tried the package on a real
        iPhone too.
      </p>

      <h2>Try it on your phone</h2>
      <div className="scan">
        <a href={DEMO}>
          <img src="/pictures/keyboard/scan.svg" alt="QR code of veynode.com/keyboard/chat" width="180" height="180" />
        </a>
        <p>
          Scan this, or <a href={DEMO}>open the chat</a> if you read this on the phone. Tap the field, then switch
          between With and Without at the top.
        </p>
      </div>

      <h2>
        Why <code>100dvh</code> and <code>position: fixed</code> fail when the iPhone keyboard opens
      </h2>
      <p>
        A phone has two viewports. The layout viewport is what CSS measures; the visual one is the part you see. Safari
        on an iPhone makes only the visual one smaller for the keyboard. Then it pushes the window up until the field
        shows. <code>position: fixed</code> goes by the layout viewport, so a bar at the bottom ends up behind the keys.
      </p>
      <p>
        Chrome on Android does the same since version 108, but there <a href={CHROME}>one word in the viewport tag</a>{" "}
        makes the page shorter instead: <code>interactive-widget=resizes-content</code>.
      </p>

      <h2>
        The fix with <code>visualViewport</code>, without a library
      </h2>
      <p>Give the page the height that is left, and undo the push:</p>
      <Code lang="javascript">{SHORT}</Code>
      <p>
        For a form in a small app this can do. What it leaves to you: Safari tells of the keyboard in one step and not
        along the way, so the page jumps while the keyboard glides. A list does not stay at its last message. When the
        keyboard goes, the field hangs in the air until it is gone.
      </p>

      <h2>
        Does <code>interactive-widget=resizes-content</code> work in iOS 27.3 Safari?
      </h2>
      <p>
        <a href={SAFARI}>Safari 27.3</a>, out since 14 December 2026, knows the word that Chrome has. It is enough for a
        page that scrolls as a whole, and not for a chat with a title bar:
      </p>
      <Code lang="html">{WORD}</Code>
      <p>We tried it on three pages, in the same simulator as the films:</p>
      <ul>
        <li>
          <b>A page that scrolls as a whole, with a fixed bar at the bottom.</b> It ends up right. Before that the page
          is out of place for about 0.4 seconds. If you can live with that jump, use the line and no library.
        </li>
        <li>
          <b>An app with a title bar, a list that scrolls by itself, and a field below it.</b> It was wrong each time.
          The page gets shorter, but Safari pushes it up as well: the title bar is out of sight, the field stands 98 px
          too high, and the last messages are hidden. It is right again once the keyboard is gone.
        </li>
        <li>
          <b>The same app, and the push undone with scrollTo(0, 0).</b> The title bar and the field end up right. The
          page still jumps while the keyboard glides, and the list does not stay at its last message.
        </li>
      </ul>
      <p>
        iOS 27.2 and earlier <a href={WIDGET}>ignore the line</a>, so people who have not updated see no change.
      </p>
      <p>
        Do not combine it with <code>@veynode/keyboard</code>. We tried that too: the title bar and the field end up
        right, but the page jumps there in one step, and the list does not stay at its last message. On Android the
        package adds the line by itself.
      </p>

      <h2>With @veynode/keyboard</h2>
      <Command text="npm install @veynode/keyboard" />
      <Code lang="javascript">{INSTALLED}</Code>
      <p>The page is a column, with the field last in it:</p>
      <Code lang="html">{LAYOUT}</Code>
      <p>In React, 18 or later:</p>
      <Code lang="javascript">{REACT}</Code>
      <ul>
        <li>The page is laid out once and the browser draws the move, so it stays smooth while your code is busy.</li>
        <li>The field being typed in is always in view, also a tall one: then it is the line with the caret.</li>
        <li>A list at its end stays there. One that was scrolled up does not move.</li>
        <li>A tap beside the field, or a drag down, puts the keyboard away.</li>
        <li>On Android it asks the browser to make the room, and does no more.</li>
      </ul>
      <p>
        About 15 kB compressed on an iPhone. <a href={SOURCE}>Source, all options and the rules we measured</a>.
      </p>

      <h2>What it cannot do</h2>
      <ul>
        <li>Follow a finger that drags the keyboard down: Safari does not tell a page where the keyboard is.</li>
        <li>Remove the bar with the arrows over the keyboard, or the small address.</li>
        <li>
          An article or a long form that scrolls as a whole page: Safari brings the field into view by itself there, and
          you need none of this.
        </li>
      </ul>

      <h2>Where it comes from</h2>
      <p>
        <a href="/">Veynode</a> is an open-source app to use Claude Code, Codex and the whole desktop of your computers
        from a browser. On a phone it is a web app, <a href="/web-app">without an app store</a>, and its chats use this
        package.
      </p>

      <h2>Questions</h2>
      <FaqList items={KEYBOARD_FAQS} />
    </main>
  );
}
