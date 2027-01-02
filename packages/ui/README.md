# @veynode/ui

The design system: shadcn components, AI Elements, stickers and Bot faces, tokens. It does not touch data or routing; components only take props.

```css
/* apps/web/src/app.css */
@import "tailwindcss";
@import "@veynode/ui/styles.css";
```

## Directories

| Directory | What goes in it | Examples |
| --- | --- | --- |
| `primitives/` | shadcn/ui (the Base UI version); every part has a `data-slot` | Button, Select, Field, Item, Sidebar, Bubble |
| `sticker/` | Object stickers: `art.ts` is the drawing data, `files.ts` that of files with the endings each is for (`fileSticker(path)`), `Sticker.tsx` is the component. `AppSticker` is that of an App: its logo, or a window with the first letter of its name, and `ToastSticker` that of a toast, `<Toaster picture={ToastSticker} />`, or of a card that says what went wrong. What a sticker does as its control is pointed at or pressed is in `actions.css`, got after the first script (`@veynode/ui/sticker-actions`); the parts of a drawing that move are marked with `parts.ts` | `<Sticker kind="laptop" size={38} />` |
| `face/` | Bot faces: the face drawing engine `screen-face.ts`, the palette `avatar.ts`, the `FaceLook` type | `BotFace`, `GroupFace`, `FaceThumb`, `AvatarPicker` |
| `ai/` | AI Elements, with Veynode's own wording and state marks | MessageResponse (Markdown), Terminal, CodeBlock, Context, Reasoning, Tool, Confirmation, QueueItem |
| `composer/` | The input of a chat: a capsule with a + (`add` gives it its menu or dialog) and a round send, which becomes two lines when one is not enough (`useComposerStacked`). Enter sends, except on a keyboard on the screen (`enterSends`). Words that do something when they are sent have the colours of `Shine` (`shining`), but not while the field scrolls (`use-shine.ts`). Names can have an icon in the place of their first sign (`marks`), as `Mention` draws them | `<Composer placeholder="Ask" onSend={send} />` |
| `diff/` | Changes: `line-diff.ts` (Myers line diff, inline change marks, hunks with context and folding; has tests), `DiffView` (lines), `FileDiff` (one file: sticker, path, +/− line counts, expand), `CodeLine` (a line of a file with its number); `CodeEditor` (a field with colors under it, for fingers), `CodeDesk` (the same lines with several cursors and the keys of Sublime Text, `@veynode/ui/code-desk`); `highlight.ts` colors code with shiki, loaded on demand; what is in `CodeThemed` has a VS Code theme, some of which are in `@veynode/ui/code-themes` | `<FileDiff path="a.py" oldText={a} newText={b} />` |
| `motion/` | The entry point for Motion and the motion parameters (`transitions`, `ease`, `duration`), the same numbers as the CSS variables; `MotionProvider` goes at the outermost level of the app | `<motion.div layout transition={transitions.morph} />` |
| `styles/` | `shadcn` → `theme` (colours and scales) → `paper` (paper) → `components` (rules by data-slot) → `icons` (their lines) → `hardware` (keys, trackpad, scroll stick, an agent's pointer) → `composer` → `motion` (motion verbs) → `ai` → `terminal-themes` → `shell` → `diff` → `picture` → `face` | |

## How components are split

- **One component does one thing and knows no business logic.** `BotFace` only knows `FaceLook` (seed, color, head shape, accessories) and `mood`, not Bots. The app decides which sticker a computer gets; here there is only `Sticker kind`.
- **One concept has only one component.** The only face is `BotFace`, wherever one is shown: places differ only in `size` and `mood`. Below 24px it is drawn flat automatically.
- **Looks come from data-slot, not from changing components.** How high a control is, concentric menu corners and bubble sizes are all in `styles/components.css`, written by `data-slot`. The Tailwind classes inside components stay as shadcn wrote them, which makes later upgrades easier. A trigger drawn as something else (`render={<Button />}`) keeps the slot of that, and so its look: `lib/own-slot.ts`.
- **What is pressed first has a face**: a `Button` of the default variant and the composer's send have a flat accent, a rim of light along top and foot within a fine line and a faint grey shade under them, after iOS 27; pressed, they swell and light up. No other button has one. One rule in `styles/components.css`.
- **No dependency on the AI SDK or Radix.** Tool state is our own `ToolState`; controlled state uses `lib/use-controllable-state.ts`.
- **The same face drawn twice does not clash.** Each instance adds a suffix to its SVG ids (`uniqueIds`), so on the phone a face in a covered page does not take the gradients of the one above it.
- **What asks or shows something, by what the person does there**, on a phone:

  | They | It is | Such as |
  | --- | --- | --- |
  | say yes or no | an alert, in the middle (`<Dialog alert>`, `alert: true` in `overlays.ts`) with `DialogAnswers` | delete a chat, sign out |
  | write one short thing | an alert with a field | rename |
  | choose from a few | a sheet as high as its rows: `Actions`, `Picker` | the menu of a chat |
  | look through a list that can be long | a sheet with a `DialogScroll`: it opens at half the screen and is pulled up | archived chats, steps |
  | write to find | the same with `data-tall`: as high as it can be at once | search, folders |
  | fill in more, a password, or go through steps | a sheet with a form | a server, a password |
  | stay, and go further in | a page, no dialog | settings |

  Nothing asks about what can be undone: it is done, and a toast has Undo. What is only to be known is a toast. An alert has two lines of title, a sentence or two and one field at most, and only its buttons close it; what needs more is a sheet, which a finger may swipe away: so it keeps what was written in it (`useDraft` of the web app). No dialog opens over another: the first one goes (`replace`).
- **What only keeps what was written is `DialogSave`**: a button under the form, on a phone a tick in the right corner, which the keyboard never covers. What does something else, such as "Continue to Google", says so on a `Button`.
- **`Dialog` is a drawer on a phone, or with `alert` a card in the middle.** Under `MOBILE_BREAKPOINT` it comes up from the bottom and can be swiped away; closed or let go, it fades as it goes, slowly at first (`--ease-in`) or on from the finger; dragged, it follows the finger, and the keyboard stays until it is let go; one whose `open` is told from elsewhere has to be closed in `onOpenChange` itself, not a moment later, or it comes back up first; one that takes the place of another keeps the page as dark as it is, and the other makes room at once; from there on it is a window in the middle. Write it once and do not choose between the two by width yourself. The shape is chosen as it opens and kept until it closes, so turning the phone loses nothing typed in it. In the drawer, content that scrolls up fades out below the handle. A width in `className` (`max-w-md`) counts only for the window.
- **A dialog goes from one height to the next in one way, without a leap**: at the start, on the way or at its end, and back as well as there. It does so by itself (`lib/grow-engine.ts`), in `--dur-travel` with `--ease-out`, and turns from where it is when it gets another height meanwhile; `Sheet` of `@veynode/chat` does for its pages, which move to the side in the same time. So no dialog has a transition of its height, or a `min-height` against leaps. What is still in the page only to leave must not give the dialog its shape: it takes no room (`absolute`), and a `DialogScroll` in it gets `data-leaves`, or the drawer would be cut to half the screen, with a handle, and leap again when it is gone. Nor may the new `max-height` cut it on the way: who animates the height animates that too. The edge at the foot stays where it is, also when a keyboard goes (`awaitOwnKeyboard`). At once only for the keyboard, the window, a finger that pulls, `data-tall` and reduced motion. Look at it frame by frame, there, back and turned halfway: one leap of a frame is not seen in a picture at the end.
- **What scrolls in a dialog reaches its edges**, and is cut off nowhere before them. A dialog that is too tall scrolls as a whole, by itself. Where only a part does, such as a list under a field, that part is a `DialogScroll`: last in the dialog, with the room under its content inside it (`--dialog-foot`), and what stays over it, a field or a button, lies on it. Its rows fade out at its top once they scroll, and before a `DialogFooter` after it, which is what stays under it. Nothing in a dialog is `sticky` at its foot: as the drawer comes up, Safari takes that for a bar at the window's foot and keeps its own toolbar in that colour, white under a dark page.
- **A drawer keeps 8 px from every edge**, as a sheet of iOS, with corners of 38 px (`--corner-drawer`); on an iPhone's home screen the lower ones are 47 px, about the same middle as those of the screen. Pulled up it reaches the edges, and has only the upper corners; one whose whole list has room before the top of the screen keeps its shape and only gets higher. Only one that can be pulled up shows a handle. What is in it is 16 px from its edges (`--dialog-side`; no `-mx-6`).
- **The head of a drawer has its name in the middle**, and in the left corner one circle, the way out: it closes the drawer, or on a page of it leads back (a `Button` with `data-corner`, and no close button beside it). It is 44 px, in line with the name and with what lies under it. In a window on a desktop the name is left and the close button right.
- **A dialog that asks is short.** Its title is the question and names the thing, one sentence says what is lost or stops, and `DialogAnswers` has Cancel and the verb. With Cancel there it has no close button. What is only good to know, such as what stays elsewhere, is left out.
- **Backdrops cover Safari's bars** where the pages run under them (`StackView`): the backdrops, and the drawer with them, lie on the document (`position: absolute`), because Safari does not paint what is fixed to the window there, and fills its address bar with the colour of what is fixed at the window's foot.
- **Overlays end above the keyboard.** `Dialog`, on a phone too, reads `--keyboard-inset` in `styles/components.css` and scrolls inside when it is too tall. The app's keyboard controller sets the variable; without it nothing changes. A drawer that closes keeps the place it had over the keyboard and goes from there.
- **What is fixed to the window keeps clear of its top** with `var(--stack-safe-top, env(safe-area-inset-top, 0px))`: a toast, a dialog, a drawer. The app sets it where something of the window lies over the page, such as the three buttons of a Mac's window. At the sides it is `--safe-left` and `--safe-right`: a toast, a drawer and a dialog stand inside them.
- **A drawer's way in starts with the first frame that shows it** (`startInSight` in `primitives/drawer.tsx`), or the time it takes to be laid out would be missing from it, and it would just be there. Until then it lies where it ends, unseen: iOS pans the whole window to a field it finds below the screen. With a field that takes the focus iOS draws next to nothing until the keyboard comes, so there the drawer fades in as the keyboard takes it up.

- **Only what is used is here.** `package.json` says that only the CSS has side effects, so an app's bundle leaves out the components it does not import. But the classes of every component go into the app's CSS, so a part nobody uses is deleted. What only the mockups or a trial outside Git take is marked `@public`, or `bun run check` says that nobody does. A module must not do anything just by being imported.
- **What can be clicked has the hand**, a button, a tab and a row of a menu as well as a link, and what is off the arrow. One rule in `styles/components.css` says so for all: no `cursor-pointer` or `cursor-default` on a part. Only what is dragged, resized or drawn on names a cursor of its own.
- **One breakpoint.** `MOBILE_BREAKPOINT` in scripts, `md:` / `@variant max-md` in styles; never the number.

- **What went wrong is said in a toast**, never in a line of its own: that would push down what is on the page. `toast` can be called before there is a `Toaster`, which an app may load later: it waits for that. A toast wears the sticker of the thing it is about, its first line says what happened, the second to which one or what to do. What says it already lies over the page, over a dialog too, and is read out. A finger pushes or flicks it away, up or to a side; one that can be undone only goes with a push up, or with its close button, which is always there. The field it is about shakes. Only where there is nothing else to show does it stand in the page.
- **What stands in rows is in one kind of card**: `Actions`, which is an `ItemGroup` in a `Card`, and is what the settings call `Rows`. One row alone is such a card too, never an `Item` with a ground of its own. All have the corner of a card and no padding: the rows reach the edges, their words begin and end 16px from them, and the tint of the row under the pointer fills all of it.
- **Such a card is lit from above**, in the dark as in the light: a light line along its top, a dark one along its foot, and between two rows the same two (`--emboss-*`). Nothing else has them.
- **The rows of one card are equally tall.** Each is as tall as the tallest of them, and none is lower than 56px, which is a name with one line under it: so it does not matter which rows have a second line. `styles/components.css` does this. A row never sets a height or a padding of its own, and the line between two rows comes by itself.
- **A name in a row has one line, and so has what is under it**: 14px and 12px, on a phone 16px and 14px. What does not fit ends in an ellipsis; no page breaks it or sets another size. Only what is there to be read may take more lines, which is what `data-read` on the group says (`<Actions isRead>`): what a choice does.
- **The icons of rows have one size each**, given as `size="row"` and never as a number: a sticker 38px, of which its drawing takes about 28, and an agent's mark, which has no outline, 28px. A line icon before the words has 20px, by itself; one after them, such as a chevron or a plus, has 16px (`size-4`), and the check of what is chosen 20px. They are in an `ItemMedia variant="icon"`, whose width `styles/components.css` sets, so that the words of all rows on a page begin in one line.
- **What a finger can do with a thing is cards of rows.** In a dialog that stands for a menu on a phone: `DialogSubject` says what it is about, `Actions` with an `Action` for each row, an icon and a verb. What takes something away comes last, in `<Actions destructive>`.

## The scales

A page says which part it takes and where that goes. It never says how high a control is, how round, how dark its shadow or how long its move: those are one of the steps here, and a step that is missing is added here first.

- **The rows of the sidebar stand in three columns**, whatever they lead to and however deep they are: the middles of the icons, the beginnings of the words, and the marks at the end. All are 32px high, 2px apart, and as wide as the sidebar allows, on a phone 44 to 52px. What belongs together is set off by the space after it: no indent, which takes the room of the words, and no line.
- **A lucide icon's line follows its size**, by `styles/icons.css`: 2 of its box of 24 up to 14px, 1.75 at 16–20px, 1.5 from 24px (the steps turn at 14.5 and 22px).
  Size it as you like and write no `strokeWidth` for this; one that is meant to be heavier has one, or in CSS `stroke-width` and `--icon-stroke` alike.
- **A control is as high as its size.** `--control` in `styles/components.css`: xs 24, sm 28, default 32, lg 36, a field 36; on a phone each is 8px higher. The corner follows from it, half of it less 6px, so a field and a button beside each other have the same; a tab of a strip, as a browser's, is one too (`data-slot="tab"`). Where a place needs another height, it is `[--control:28px]`; a height or a corner in a class does nothing. A button that is a row, or has several lines, gets `data-wide` and is as high as its words. A finger hits 44px in any case.
- **A select in a row has no ground**: its words are grey, as what other rows say at their end, and its arrow ends where the row does. The ground comes when it is used.
- **One of several is chosen with `Picker`**: a menu at its button, on a phone a dialog. `Select` is for a row of settings, where the values are a word or two, and is a menu everywhere.
- **A moment is chosen in two rows**, its day with `DatePicker` and its time with `TimePicker`: both take the moment itself in ms, and each changes its part. They look like selects. The day has a calendar at its button, on a phone in a dialog; it is always six weeks high, so nothing moves from month to month, and a week begins as it does where the device is from. With `min` nothing before it can be chosen, and what would be becomes `min`. No `date` or `time` field of the browser: each draws its own.
- **A time is written by `lib/times.ts`**, and nowhere else: `whenOf` in a list, `timeOf` and `atTimeOf` in a sentence, `dateOf` for a day. The words are English, and the clock has 12 or 24 hours as `Intl` says it of the device. In Chrome that is the language of the browser: it does not know what the system is set to.
- **A row of a menu or a select** is 36px, for a finger 44px, and on a phone with larger words; a height in a class does nothing.
- **Corners** `--corner-*`, by what has them: `rounded-sm` 8 a line of words, `rounded-md` 10 what lies in a panel, and a row of the sidebar, `rounded-lg` 14 a notice, `rounded-xl` 16 a panel, `rounded-2xl` 22 a card, `rounded-3xl` 24 a dialog, `rounded-4xl` 9 a sheet; `--corner-drawer` 38 a sheet on a phone.
- **Shadows** `--shadow-*`, only for what lies over the page: `shadow-sm` a thing as small as a finger, or what slides in its own line and would be cut off with more, `shadow-md` the composer, `shadow-lg` what opens or is carried, `shadow-xl` a dialog.
- **Words** are 12, 14, 16, 17 or 24px: `text-xs`, `sm`, `base`, `lg`, `2xl`. In a chat (`data-slot="transcript"`) `base` is 15 on a wide screen, and 16 on a phone.
- **Layers** `--layer-*`: page, divider, carried, overlay, picture, toast, splash.
- **Times and curves** `--dur-*`, `--ease-*` in `styles/motion.css`, and the same in `motion/tokens.ts`. A class with `transition` in it takes `tint` by itself.
- **Colours are readable.** Words are 4.5:1 on what is under them, also the white ones on each accent and a state's on its tint; the line of an empty box or circle (`--faint`) is 3:1. A field is a soft ground with a light line, less than 3:1, so it always has its name over it or words in it; the one that is written in has a line in the accent. A search has a magnifier instead (`SearchInput`). The accent is a ground, not a colour for words: a link is `--link`. There is one red, `--failed`; `--destructive` is its name in shadcn.
- **One ring says where the keyboard is**, the same for everything: a part brings none of its own. What fills a card, or its top, has the card's corners (`border-radius: inherit`), or the card would cut the ring's.
- **`Notice` is the line of news** over or under what it is about ("Not connected"), with what can be done about it at its end.

## Icon sizes

The size is what is given to the icon (its box). Stickers leave a rim of their box empty.

| Where | Sticker | Line icon | Agent's mark |
| --- | --- | --- | --- |
| Inside running text (a name after an @, in a bubble and in the composer) | 1.85em | 1.6em | 1.3em |
| Rows of a card (`size="row"`) | 38 | 20 before the words, 16 after | 28 |
| Rows of the sidebar and of a task | 24, on a phone 32 | 16 | |
| Menus, pickers, tabs, breadcrumbs, search results | 20 | 16 | 20 |
| Buttons | | 16, `xs` 12, the composer's + 20 and on a phone 22 | |
| A step or a changed file in a chat | 18 | | |
| A file that was sent, the subject of a dialog | 32 | | |
| A card that asks | 40 | | 40 |
| A page or an empty place that is about one thing | 88, a file's preview 128 | | |

Inside text the sizes are the variables `--mention-*` of `styles/components.css`, so that they follow the text: what is seen is about `--mention-icon` (1.45em), and `--mention-gap` (0.25em) is between it and the name. A flat drawing, such as a Mac mini, is scaled up there. Never pass another size for one of them: the styles set it.

## Motion: CSS or Motion

- **Nothing moves because it was mounted.** A page that loads, a layout that changes with the window and a list that is drawn again just show what they have. Motion answers something that happened: a hover, a press, a panel someone opens, a message that arrives. So a rule hangs on the state that says so (`:hover`, `[data-starting-style]`, `arrival`), never on a bare `data-slot`.
- **CSS handles the verbs**: tint, lift, glide, pop, detail (switches, progress), shimmer. They are written by `data-slot` in `styles/motion.css` and need no JS. A `Button` that is a row of a list gets `data-wide`: it keeps its place when pressed, and its ground answers.
- **Some moments are functions**, `hop(icon)`, `shake(field)`, `rise(words)` and `breathe(button)` in `motion/signals.ts`: something begins to need the person (as in the Dock), what they wrote was refused (as at the Mac's login), and a line that says what goes on says something else (`useRise` calls that one), and what a button needs is written (`useBreath`, once for each time a dialog is open). `shred(what, from)` is for what is deleted and cannot be brought back, and for nothing else: what has an Undo must not look destroyed. As a style on "it waits" they would play again each time that is drawn or shown. Call them when it happens, in an effect.
- **Motion handles only three kinds**: layout changes (the input going from one line to two), exit animations (`AnimatePresence`), and gestures and springs with velocity. Components get `motion` and `transitions` from `@veynode/ui` and do not import `motion/react` directly; the parameters are in one place only, `motion/tokens.ts`.
- **The picture viewer has springs of its own.** `PictureViewer` moves as in Telegram: two fingers and a double tap for closer, a swipe or a tap at the side for the next, a tap or a pull up or down to put it back in its place on the page. Every number of it (scale, place, row, pull) can be caught by a finger in the middle of a move and goes on with the finger's speed, so one loop writes them all: `picture-stage.ts` takes the gestures and draws, `picture-math.ts` has the numbers and the tests.
- **Videos and sounds have the browser's own controls.** `MediaPlayer` stands in a page, `MediaViewer` fills the screen. When the browser cannot play a file they say so, and one that stopped coming can be tried again.
- It uses the async `motion` of Motion 15: the layout and drag code loads only when first used (chunks of about 12 KB + 5 KB gzip after bundling); what is always there is about 36 KB gzip. So the web app has no `motion` in its first script: one component there that uses it brings all of that. A list that is loaded later tells Motion itself what it is scrolled in (`Scroller` in `SessionList.tsx`).
- **Do not let Motion handle anything that something else scrolls.** The virtual list scrolls the messages. Motion's layout animation would take its repositioning scroll for a layout change, and messages would be thrown down and then come back. Glide the whole content by hand for this (`use-glide.ts` in `@veynode/chat`).
- Motion combines translate, scale and rotate into one `transform` in the inline style: do not put it on an element that writes `transform` itself (the tilt of `BotFace`, the positioning of Base UI popups).

## Syntax highlighting in diffs

- What makes tokens (`highlight-core.ts`: a part of the shiki core, the JavaScript regex engine, no WebAssembly, and the themes `github-light` and `github-dark-default`) is one chunk, and each language is another. They are downloaded the first time a diff in that language is shown, and all later diffs share them. The main bundle has only the language table and the queue.
- The first download is about 45 KB gzip, plus each language (Python 9 KB, Markdown 6 KB, TypeScript 16 KB).
- **An app that calls `highlightInWorker()` once has the coloring done in a worker**, which loads these chunks itself. The first text in a language takes some 0.1 to 0.3 seconds (it compiles the language's patterns), in which the page would stand still. Without the call, or where the worker fails to start, the page does it: an MCP App's page is one file and may not start one.
- Texts are colored one at a time (`highlight-queue.ts`). Of a code block that is still being written, only the last state is.
- The full text before and after the change is colored once each, then matched up by line number, so lines inside multi-line strings and block comments get the right colors.
- The language is chosen by file extension (`languageOf`). Languages not in the table and failed loads are shown as plain text; it also falls back to plain text when the tokens do not add up to the original line.
- Colors and inline change marks are layered together (`linePieces`, has tests).
- A text's colors are kept as numbers (`coloured.ts`); a line's pieces are made of them when it is drawn (`tokensOf`).

## Long texts

A phone's page has some 6 KB for each colored word, so thousands of lines at once end it. Diffs, code blocks and terminal output are drawn in stretches of 50 lines (`lib/stretch.tsx`): one more than 800 px away from the view is a single text, as high and as wide. So the scroll bar, selecting, copying and finding in the page go on as if all of it were drawn. A stretch asks what it is scrolled in, so what only scrolls sideways has `overflow: auto hidden`.

Streamdown is pinned: `code-stretches.tsx` gives it an element as the content of a token, which its types do not allow. After an update, look at a code block of more than 100 lines.

## A screen folded halfway

`styles/fold.css`: nothing that is pressed or read lies on the fold of an iPhone Duo. Like a book, what has two parts is divided there, and a dialog is in the right half; like a laptop, pictures are above and what is pressed below. It goes by the viewport segments, not `device-posture`, which goes back and forth while the screen is moved. Flat, and where a browser does not tell the segments (Safari 27 only with its two feature flags), none of it counts. Chrome on Android tells them by itself. There a screen with two halves as wide as a phone, but less than `md` together, keeps the layout of a phone, with its sheets and what is in the middle in the right half; and as the keyboard makes the page less high, a dialog goes to the upper half when next to nothing is left of the lower one. Menus go to the half that was pressed (`InHalf`). What has its content in the middle of a page is `flex-middle` instead of `flex-1` (`app.css` of the web app), and `scripts/check-pages.ts` finds what is not.

## Adding a component

1. shadcn components: run `npx shadcn add` somewhere else, then copy the result into `primitives/` without the parts nobody uses, change imports to relative paths and keep `data-slot`. `styles/shadcn.css` has only the utilities in use: bring those it needs too.
2. Change the look in `styles/` by `data-slot`; do not change the classes in the component.
3. Export it from `src/index.ts`.
