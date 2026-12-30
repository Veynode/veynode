import { GITHUB } from "../links";
import { Code } from "../parts/Code";
import { FaqList, type FaqItem } from "../parts/FaqList";

const TANSTACK = "https://tanstack.com/virtual/latest/docs/chat";
const VIRTUA = "https://github.com/inokawa/virtua";
const VIRTUA_CHAT = "https://github.com/inokawa/virtua/blob/main/stories/react/advanced/Chat.stories.tsx";
const PRETEXT = "https://github.com/chenglou/pretext";
const VIRTUOSO = "https://virtuoso.dev/message-list/";
const OURS = `${GITHUB}/tree/main/packages/virtual-list`;
const SCRIPT = "/chat-lists.zip";

const TANSTACK_CODE = `const virtualizer = useVirtualizer({
  count: messages.length,
  getScrollElement: () => scroller.current,
  estimateSize: () => 120,
  getItemKey: (index) => messages[index].id, // not the index
  anchorTo: "end",
  followOnAppend: true,
});`;

const VIRTUA_CODE = `// true only in the render that puts older messages in front
<Virtualizer data={messages} shift={olderCameIn}>
  {(message) => <Message key={message.id} {...message} />}
</Virtualizer>`;

const OLDER: readonly (readonly [string, string])[] = [
  ['TanStack Virtual, with anchorTo: "end" and ids as keys', "Did not move"],
  ['TanStack Virtual, without anchorTo: "end"', "Off the screen"],
  ["TanStack Virtual, with the index as the key", "Off the screen"],
  ["virtua, with shift in that render", "Did not move"],
  ["virtua, without shift", "Off the screen"],
  ['@veynode/virtual-list, with anchor="end"', "Did not move"],
];

const HEIGHTS: readonly (readonly [string, string, string])[] = [
  ["TanStack Virtual, estimateSize 120", "78% too low", "84% too low"],
  ["TanStack Virtual, estimateSize 550", "6% too low", "37% too low"],
  ["virtua", "10% too low", "15% too low"],
  ["@veynode/virtual-list", "1% too low", "3% too low"],
];

export const CHAT_LISTS_FAQS: readonly FaqItem[] = [
  {
    asks: "Why does my React chat jump when older messages load?",
    answer:
      'The list does not know that the rows came in front, so it keeps the scroll position and not the message. In TanStack Virtual set anchorTo: "end" and return the message\'s id from getItemKey. In virtua set shift to true in the render that adds the older messages. With that, the message being read did not move by a pixel in our test.',
  },
  {
    asks: "Which React virtual list is best for an AI chat?",
    answer:
      "TanStack Virtual if you want to control all of it or already use it, virtua if it should be small and quick to set up, @veynode/virtual-list if the messages are long Markdown and the scroll bar should be right without an estimate. Set up right, none of the three jumped in our test.",
  },
  {
    asks: "What should estimateSize be for a chat?",
    answer:
      "Close to the average height of your messages at that width. With long AI answers, 120 px made the list 78% too short in a window 1000 px wide. 550 px was 6% off there, but 37% off at 402 px, as the same text is higher on a phone.",
  },
  {
    asks: "Does a short chat need a virtual list?",
    answer:
      "No. 2,000 long answers took about 4 seconds to open without one and about 0.2 with any of the three. We did not look for the length at which it begins to matter.",
  },
  {
    asks: "Why does my test say that TanStack Virtual jumps?",
    answer:
      "It may write scrollTop in the same frame in which the list corrects the position. The correction starts from the last scroll event, so it writes over your step. Send wheel or touch input instead, as a person would.",
  },
];

/** What was measured, and with what, is in public/chat-lists.zip. */
export function ChatLists() {
  return (
    <main className="wrap" id="topic">
      <h1>Three React virtual lists for an AI chat, measured</h1>
      <p className="lead">
        We scrolled the same 2,000 long answers with TanStack Virtual, virtua and our own list. Set up right, none of
        them jumped, in Chromium or in the simulator of an iPhone. One wrong setting, and the message being read leaves
        the screen when older ones load.
      </p>
      <p className="soft">
        One of the three is ours, so check us: <a href={SCRIPT}>download the script</a>. Measured on 30 December 2026.
      </p>

      <h2>What makes a chat jump</h2>
      <p>
        We put 15 older messages in front while the reader was in the middle of the list. This is where the message at
        the top of the screen went:
      </p>
      <div className="scroll">
        <table className="even">
          <thead>
            <tr>
              <th scope="col">Setup</th>
              <th scope="col">The message being read</th>
            </tr>
          </thead>
          <tbody>
            {OLDER.map(([setup, went]) => (
              <tr key={setup}>
                <th scope="row">{setup}</th>
                <td data-name="Message">{went}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        So if your chat jumps, look at this first. In TanStack Virtual, as <a href={TANSTACK}>its chat guide</a> says:
      </p>
      <Code lang="javascript">{TANSTACK_CODE}</Code>
      <p>
        In virtua, as in <a href={VIRTUA_CHAT}>its chat example</a>:
      </p>
      <Code lang="javascript">{VIRTUA_CODE}</Code>
      <p>
        With any of them, let nothing else write <code>scrollTop</code> while the list does.
      </p>

      <h2>Scrolling up: no jumps in any of them</h2>
      <p>
        We sent Chromium 159 wheel events for 16,800 px, and touches that drag and fling. The rows moved as in a page
        without a virtual list, and no frame was blank.
      </p>
      <p>
        Safari on an iPhone is harder, since a list cannot correct the scroll position at will during a fling. In the
        simulator of an iPhone 18 Pro with iOS 27.3 we flung each list 4 to 6 times, also with older messages arriving
        in the middle of a fling. None of them jumped there either.
      </p>

      <h2>Our first result was wrong</h2>
      <p>
        At first we took 40 px off <code>scrollTop</code> in each frame and looked at how far the rows moved. TanStack
        Virtual was off in 19 of 400 frames, each time by exactly 40 px.
      </p>
      <p>
        Those 40 px were our own step. When a row is drawn for the first time, TanStack Virtual measures it and corrects
        the scroll position, starting from the last <code>scroll</code> event. Our script had moved the list in the same
        frame, and that event was still to come, so the correction wrote over the step. With real wheel and touch input
        all of it was gone.
      </p>

      <h2>Where they differ: the scroll bar</h2>
      <p>
        A list has to say how high all its rows are before it has seen them. This is how far each was from the true
        height, five seconds after it opened and with nobody scrolling:
      </p>
      <div className="scroll">
        <table className="even">
          <thead>
            <tr>
              <th scope="col">List</th>
              <th scope="col">1000 px wide</th>
              <th scope="col">402 px wide</th>
            </tr>
          </thead>
          <tbody>
            {HEIGHTS.map(([list, wide, phone]) => (
              <tr key={list}>
                <th scope="row">{list}</th>
                <td data-name="1000 px wide">{wide}</td>
                <td data-name="402 px wide">{phone}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        120 is what TanStack Virtual&rsquo;s example has, for short messages. 550 fits long answers in the wide window.
        On a phone the same answers are half as high again, so it needs another number there.
      </p>
      <p>
        Ours reads fonts and margins from your components and works out where the lines of the Markdown end, with{" "}
        <a href={PRETEXT}>Pretext</a>. For 2,000 answers that takes a few seconds in the background. Half a second after
        opening it was still 6 to 8% too high.
      </p>
      <p>
        People who drag the scroll bar, or judge by it how long a chat is, will notice. Those who only scroll with a
        wheel or a finger probably will not.
      </p>

      <h2>Which one to take</h2>
      <ul>
        <li>
          <b>
            <a href={TANSTACK}>TanStack Virtual</a>
          </b>{" "}
          if you want to draw the list yourself, need another framework, or already use it. It gives the most control
          and wants the most settings.
        </li>
        <li>
          <b>
            <a href={VIRTUA}>virtua</a>
          </b>{" "}
          if size matters, or you want little to set up. Its docs say from about 3 kB compressed.
        </li>
        <li>
          <b>
            <a href={OURS}>@veynode/virtual-list</a>
          </b>{" "}
          if the messages are long Markdown, the width varies, and the scroll bar should be right without an estimate.
          It is for React only, 22 kB compressed, or 46 kB with the Markdown part. It is new, and nobody but us uses it
          yet.
        </li>
        <li>
          <b>None</b> for a short chat. All 2,000 answers took about 4 seconds to open without a virtual list, and about
          0.2 with any of the three.
        </li>
      </ul>

      <h2>What we did not test</h2>
      <ul>
        <li>A real iPhone, and flings that follow each other without a rest.</li>
        <li>Firefox, Safari on a Mac, and Android phones.</li>
        <li>Memory and battery.</li>
        <li>
          <a href={VIRTUOSO}>Virtuoso Message List</a>, which needs a paid licence.
        </li>
      </ul>

      <h2>How we measured</h2>
      <p>
        TanStack Virtual 3.15.5, virtua 0.56.1 and @veynode/virtual-list 0.1.0, with React 19.3. All three drew the same
        made-up answers with react-markdown and the same CSS: headings, lists, code and tables. The first two are set up
        as their own chat examples do it.
      </p>
      <p>
        <a href={SCRIPT}>The script</a> prints the numbers from Chromium, but not the opening times and the heights
        after half a second, which we took with another one. The iPhone runs were done by hand.
      </p>

      <h2>Where this comes from</h2>
      <p>
        <a href="/">Veynode</a> is an open-source app to use Claude Code, Codex and the whole desktop of your computers
        from a browser. Its chats run on our list. The other thing a chat on a phone needs is{" "}
        <a href="/keyboard">a page that moves with the keyboard</a>.
      </p>

      <h2>Questions</h2>
      <FaqList items={CHAT_LISTS_FAQS} />
    </main>
  );
}
