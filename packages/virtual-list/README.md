# @veynode/virtual-list

A virtual list for React, made for chats and AI answers. It takes the place of `items.map(...)` and keeps only the rows near the screen in the page, so the length of a chat does not matter to the browser. It holds the reader's place when older messages load above, stays at the end while an answer is written, and knows how high text and Markdown will be before it is drawn.

- **No sizes to write down.** It reads fonts, padding and margins from your own components, so `estimateSize` and constants copied from the CSS are not needed.
- **A height is exact or unknown, never guessed.** A row it cannot tell is drawn out of sight and measured.
- **Rows are ordinary React** in ordinary order: no `column-reverse`, no wrapper to position, no ref on each row.
- React 18 and 19, MIT. 22 KB gzipped, or 46 KB with the heights of Markdown.

```bash
npm install @veynode/virtual-list
```

**An early version.** It comes out of [Veynode](https://veynode.com), whose chats, file lists and logs run on it; no other project has used it yet, and names may still change before 1.0.

## Usage

Put it in anything that scrolls. There is nothing else to set up.

```tsx
import { VirtualList } from "@veynode/virtual-list";

// A list
<div style={{ height: "100dvh", overflowY: "auto" }}>
  <Title />
  <VirtualList items={sessions}>{(session) => <SessionRow session={session} />}</VirtualList>
</div>

// Rows of one height
<VirtualList items={files} height={44}>{(file) => <FileRow file={file} />}</VirtualList>

// A chat: opens at its last row and stays there while the reader is there
<div style={{ height: "100dvh", overflowY: "auto" }}>
  <VirtualList items={messages} anchor="end" onNearStart={loadOlder}>
    {(message) => <Message message={message} />}
  </VirtualList>
</div>
```

| Prop | |
| --- | --- |
| `items`, `children` | The items, and what draws one |
| `keyOf` | What tells a row from the others. Only needed if the items have no `id` |
| `height` | A number, or `(item, width, by) => px`, with `undefined` for a row that has to be drawn to know |
| `samples` | Rows that the list draws once, out of sight, to read heights from. What they say is `by` in `height` |
| `estimate` | What a row of unknown height counts for until it is drawn. By default the average of those that are known, or 80 |
| `gap` | Space between rows, in px |
| `anchor` | `"end"` for a chat |
| `onNearStart` | Time to load older rows: the first one is less than three views away, or twenty for a reader who has left the end. Called again when the first row is another one, and when it is close. It gets `around`, and whether it is less than three |
| `onNearEnd` | The same for the end, when the last row is drawn. It gets `around`: a function that says which rows are to stay for the reader, for a list that lets go of others as it loads |
| `hasLater` | There are rows after the last one that are not here: nobody counts as at the end there, and nobody is taken along with it |
| `onAtEndChange` | For a button that goes to the end: `onAtEndChange={setAtEnd}` |
| `onFollow` | What came or grew at the end has just moved what the reader sees, by this many px. Called before it is painted, to draw the jump as a glide |
| `defaultPosition` | Where it opens, as `onPositionChange` gave it. Read only when it opens. Without it, or when its row is gone, it opens as usual |
| `onPositionChange` | The reader has come to rest somewhere else, or the list goes: `{ key, top }`, the row at the top of the screen and how far from there it is, and `part`: the paragraph read in a row that runs past the top, so that a long answer is found again at another width. `undefined` where it would open by itself: at the start, or at the end of a chat |
| `choice` | One row can be chosen with the keys while the focus is in a field over the list: `{ listId, label, chosen, optionId }`. The list is then a listbox for a screen reader and its rows are options; how the chosen one looks is up to `children`, by a field of its item. `scrollTo` keeps clear of the `scroll-padding-top` of what scrolls then, and always of its `scroll-padding-bottom` |
| `ref` | `scrollTo(key, { align, smooth })`, `scrollToEnd({ smooth, onJump })`, and `hold(element, up)`, which keeps an element of a row where it is on the screen while its row grows, also at the end of a chat |

State of a row that has to last, such as whether it is open, is kept outside and put into the items. They may be put together anew with every render: only rows with a field that changed are drawn and asked for their height again.

```tsx
const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

<VirtualList items={steps.map((step) => ({ id: step.id, step, open: open.has(step.id) }))}>
  {({ step, open }) => <Step step={step} open={open} onToggle={() => setOpen(toggled(open, step.id))} />}
</VirtualList>;
```

To open a list again where the reader left it, keep its position. It goes by the row, so it also holds when rows came or changed in the meantime:

```tsx
const places = new Map<string, VirtualListPosition | undefined>();

<VirtualList
  key={chat.id}
  items={chat.messages}
  anchor="end"
  defaultPosition={places.get(chat.id)}
  onPositionChange={(position) => places.set(chat.id, position)}
>
  {(message) => <Message message={message} />}
</VirtualList>;
```

Groups with headings are one list each, one below the other in the same scroll area. One that is far out of view draws no rows. To open at a certain row, such as one that was searched for, call `scrollTo` in an effect.

## Heights

Start without `height`. Every row is then measured when it is scrolled to, and the reader's place holds. With `height` the list works out how high all rows are, a little at a time from when it opens, so the scroll bar soon comes close to the truth ([measured below](#measured-against-others)).

No number is written twice. A **sample** is a row, or a part of one, that the list draws once where nobody sees it, with your own component, in its own place and as wide as its rows. The heights of the others are worked out from what is read there:

```tsx
import { heightSample, VirtualList } from "@veynode/virtual-list";
import { markdownSample } from "@veynode/virtual-list/markdown";
import { textSample } from "@veynode/virtual-list/text";

const samples = {
  bubble: textSample((text) => <Bubble>{text}</Bubble>), // rows with one text
  answer: markdownSample({ draw: (text) => <Answer>{text}</Answer>, parse }), // rows of Markdown
  step: heightSample(<Step title="Sample" />), // rows of one height
};

<VirtualList
  items={messages}
  samples={samples}
  height={(m, _, by) => (m.card ? undefined : m.mine ? by.bubble(m.text) : by.answer(m.text))}
>
  {(m) => <Message message={m} />}
</VirtualList>;
```

- **`undefined`** is for a row that has to be drawn to know: a card, a formula. The list draws such rows out of sight, a few at a time, those next to the reader first, while nobody scrolls. So their heights are known ahead too, only a little later.
- `textSample` and `markdownSample` give `undefined` by themselves where a line's end is too close to tell, and for Markdown they do not know: HTML, footnotes, a block that the sample does not have in that place, such as a table in a list.
- `markdownSample` asks two things of the CSS. Code wraps (`white-space: pre-wrap`). In a table every column but the last is as wide as what is in it: its cells have one element inside, `width: max-content`, with a `max-width` if a column is not to push the others away. A cell with `whole` in the tree stays in one line, however wide (`white-space: nowrap; max-width: none`). The last one has the rest of the width, or its `min-width`, and its words wrap anywhere.
- `parse` gives the tree that is drawn, as remark makes it, with the same plugins.
- For a row of several parts write the sample yourself: `{ node, read: (drawn) => (item) => px }`, with `textIn(drawn)` for the texts in it, which show `WORDS`.
- In development the console says when a row is not as high as its `height`. The list then goes by what was drawn.
- `./text` brings [Pretext](https://github.com/chenglou/pretext) and is 43 KB gzipped with the list, `./markdown` 46 KB. The list alone is 22 KB.

### With react-markdown

```tsx
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { VirtualList } from "@veynode/virtual-list";
import { markdownSample } from "@veynode/virtual-list/markdown";

const plugins = [remarkGfm];
const parser = unified().use(remarkParse).use(plugins);
const Answer = ({ text }) => (
  <div className="answer">
    <ReactMarkdown remarkPlugins={plugins} components={components}>{text}</ReactMarkdown>
  </div>
);

const samples = {
  answer: markdownSample({
    draw: (text) => <Answer text={text} />,
    parse: (text) => parser.parse(text).children,
  }),
};

<VirtualList items={answers} samples={samples} height={(a, _, by) => by.answer(a.text)} anchor="end">
  {(a) => <Answer text={a.text} />}
</VirtualList>;
```

`components` puts one element around what is in a table's cell. [demo/markdown.tsx](https://github.com/Veynode/veynode/blob/main/packages/virtual-list/demo/markdown.tsx) and [its CSS](https://github.com/Veynode/veynode/blob/main/packages/virtual-list/demo/markdown.css) are all of it; the lines that the CSS needs are marked there.

## What to know

- Rows leave the page when they leave the screen, and their state with them. See [RULES.md](RULES.md).
- Find in page, "select all" and the Tab key know only the rows that are drawn. A selection made by hand keeps up to 300 rows between its ends, to be copied whole; of a longer one only the ends and what is in view.
- While its width changes, as beside a panel that slides in, the rows in view follow, and the others when it has come to rest.
- A step up, however small, leaves the end. The list follows it again when the reader comes back down to it. The last bit of the way is the reader's own: the list goes there only when something comes, and not before a fling is over.
- A row takes whole px, so up to 1 px more than it is high. Browsers scroll by whole px: with 43.3 px what is in view would shift by the rest each time a row above it is measured.
- `scrollToEnd` ends a fling, of a finger and of a trackpad. A finger's takes two frames to stop, so how far the list went is told to `onJump`, to draw it as a glide; do not read it from `scrollTop` right after the call.
- It keeps its scroll position when `items` change. For other content, such as another chat, give it a `key`.
- `scrollTo` does nothing for a key that is not in the list.
- While it is hidden (`display: none`), on its own or with its scroll area, it does nothing at all, and catches up when it is shown.
- A row that is dragged past the one the reader is at is not followed: the view stays where it is.
- Browsers end an element at about 33 million px: 760,000 rows of 44 px. Rows beyond that cannot be reached.
- It does not do: a page that scrolls as a whole (it says so in an error), lists that scroll sideways, grids, columns that line up over all rows, and headings that stick.
- On the server, and so in a page built ahead, the list has no rows: how high they are depends on the width. Of the samples the HTML has the text, hidden. What a search engine is to read does not belong into a virtual list.

## How exact the heights are

Measured on 30 December 2026 with the 10,000 made-up answers of the demo, drawn by react-markdown: headings, lists, tasks, quotes, code, tables, links, emoji and Chinese. The first 500 were drawn and compared.

| | Known before drawing | Of these right, to half a px |
| --- | --- | --- |
| Chromium 156, 720 px wide | 466 of 500 | 466 |
| Safari, iPhone 18 Pro simulator, iOS 27.3, 402 px wide | 415 of 500 | 415 |

The others were given as unknown, most of them for inline code close to the end of a line. The list draws those out of sight to know.

One such answer, five or six blocks long, took about 1 ms on a Mac with an M3 Pro, and some 0.8 ms of that is remark's parsing. The list does this work in pieces of 6 ms with pauses in between, the answers next to the reader first, so the page can be used meanwhile. If you have the parsed trees already, let `parse` return those.

## Questions

**Why does a virtual list jump when it scrolls up?** Because it guesses the height of rows nobody has seen, and has to correct the guess when they are drawn. A list that corrects the scroll position before the frame is painted does not jump: in Chromium and in Safari on iOS neither TanStack Virtual, nor virtua, nor this one did ([measured](#measured-against-others)). If yours does, look for a list that does not hold the reader's place, items without a key of their own, or `scrollTop` written by hand beside it.

**How can a chat load older messages without a jump?** Give each message an `id` and put the older ones in front of `items`, with `anchor="end"` and `onNearStart`. The list keeps the message that is being read where it is on the screen.

**How does it stay at the bottom while an AI answer streams in?** With `anchor="end"` it follows as long as the reader is at the end. One step up, however small, and it stops; back at the end it goes on. Give `undefined` as the height of the answer being written, and it is measured as it grows.

**How is the height of Markdown known without drawing it?** The list draws one sample with one of each block, reads fonts, line heights, padding and margins from it, and works out from the Markdown tree where each line ends, with [Pretext](https://github.com/chenglou/pretext). It knows paragraphs, headings, lists, tasks, quotes, code, rules and tables.

**Does it work with TanStack Virtual, or instead of it?** Instead: the engine of TanStack Virtual is inside.

## Others

As their pages said on 30 December 2026:

| | Heights of rows | Licence | Take it when |
| --- | --- | --- | --- |
| [TanStack Virtual](https://tanstack.com/virtual/latest/docs/chat) | measured once drawn, `estimateSize` before | MIT | you want to draw all of the list yourself, or need another framework, grids or sideways scrolling |
| [virtua](https://github.com/inokawa/virtua) | measured once drawn | MIT | size matters most (from 3 KB), or you use Vue, Solid, Svelte or Angular |
| [Virtuoso Message List](https://virtuoso.dev/message-list/) | not said | commercial, by the seat | you want a finished chat list with support |
| [Pretext](https://github.com/chenglou/pretext/blob/main/pages/demos/markdown-chat.md) | worked out before drawing | MIT | you write the list yourself: it measures text, and its demo shows a chat of Markdown |
| [PretextUI](https://www.npmjs.com/package/@pretextui/react) | worked out before drawing, from a font, line height and padding that you give | MIT | your rows are one text each |
| [pretext-chat](https://github.com/ShipItAndPray/pretext-chat) | worked out before drawing | none given, and not on npm | you want finished bubbles and a composer to start from |
| @veynode/virtual-list | worked out before drawing where it can tell, else measured out of sight | MIT | you have a chat or a feed in React with components and CSS of your own |

### Measured against others

On 30 December 2026, in Chromium 159: 2,000 of the demo's answers, the same components and CSS in each list, set up as its own chat example does (TanStack Virtual 3.15.5 with `estimateSize` 120, virtua 0.56.1).

**No jumps in any of them.** The browser was sent wheel events (16,800 px up from the end, 1000 px wide), and touches that drag and fling (402 px wide). Rows moved as in a plain list without virtualization, and no frame was blank.

Safari on iOS is the harder case, since a list cannot correct the scroll position at will during a fling. In the simulator of an iPhone 18 Pro with iOS 27.3 each list was flung up 4 to 6 times: through a long chat, with 15 older messages put in front in the middle of a fling, and the same in a chat of 4 messages, close to its start. None of the three jumped or was blank there either. Not tried: a real iPhone, and flings that follow each other without a rest.

**The scroll bar differs.** This is the height each list gives itself while nobody scrolls, against that of all 2,000 answers drawn:

| | 1000 px wide | 402 px wide |
| --- | --- | --- |
| All drawn | 1,176,177 px | 1,756,579 px |
| @veynode/virtual-list, after half a second | 8% too high | 6% too high |
| @veynode/virtual-list, after 5 s | 1% too low | 3% too low |
| virtua | 10% too low | 15% too low |
| TanStack Virtual, estimate 120 | 78% too low | 84% too low |

With an estimate near the average TanStack Virtual comes close as well: that is a number to find and to keep right for each width. Drawing all 2,000 without a virtual list took about 4 seconds to open; each of the three took about 0.2.

## Testing

```bash
bun run --cwd packages/virtual-list demo            # a chat and, with ?lines, a plain list; "Check" tests the list in this browser
bun run --cwd packages/virtual-list demo:markdown   # 10,000 answers; "Compare" tests the heights in this browser
bun test packages/virtual-list
```

Scrolling needs a real layout, so it is tested in the browser: **Check** in the demo scrolls, changes, hides, leaves and opens a chat 400 times at random and looks at every painted frame for blank parts, gaps, a reader's row that moved, an end that was left, and an `onFollow` that said something else than what happened. Then it hides the list on its own. `?seed=2` walks another way, `?count=5000` is a longer chat. Run it in Chromium after a change to how the list scrolls or measures; in Safari and in the iOS simulator before a release and after an update of `@tanstack/virtual-core`.

## How it works

[TanStack Virtual](https://tanstack.com/virtual) lays out the rows, holds the reader's row and writes the scroll position; on iOS it keeps a correction back until a fling is over. Ours is around it: heights before drawing (samples, [Pretext](https://github.com/chenglou/pretext) for where lines end, and rows drawn ahead), staying at the end, finding the scroll area and what is around the list, and drawing 800 px ahead, once the first frame of the list is painted. TanStack is not visible outside, so it can be replaced.
