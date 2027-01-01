# @veynode/keyboard

Makes a web page behave like a native app around the phone's on-screen keyboard. On iOS, Safari lays the keyboard over the page: a chat's input at the bottom is covered or the whole page is pushed up, and `100dvh` does not change. With this package the page ends above the keyboard and moves with it, the line being typed is always visible, a chat stays at its last message, and a tap on empty space or a drag down puts the keyboard away.

**[See it with and without, and try it on your phone](https://veynode.com/keyboard)**

- Works in Safari, in web apps on the home screen and on Android, where the browser is asked to make the room itself.
- On iOS the browser draws the move, on the keyboard's own curve, so it stays smooth while the page is busy.
- Plain DOM, no dependencies, some 15 KB gzipped. A React hook is in `/react`.

```bash
npm install @veynode/keyboard
```

**An early version.** It comes out of [Veynode](https://veynode.com), whose chats use it; no other project has used it yet, and names may still change before 1.0. The iPad is still being tested. What was tried where is in [TESTING.md](TESTING.md).

## Usage

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
```

```ts
import { installKeyboard } from "@veynode/keyboard";

const uninstall = installKeyboard();
```

```css
#app { display: flex; flex-direction: column; height: calc(100dvh - var(--keyboard-inset, 0px)); }
#messages { flex: 1; min-height: 0; overflow-y: auto; }
input, textarea, select { font-size: max(16px / var(--keyboard-page-zoom, 1), 1em); }   /* below 16px, iOS zooms the page on focus */
```

```html
<div id="app">
  <div id="messages" data-keyboard-scroll="end">…</div>
  <form>…</form>
</div>
```

That is a chat: the form is last in the column and needs no `position: fixed`. [demo/chat.html](https://github.com/Veynode/veynode/blob/main/packages/keyboard/demo/chat.html) is all of one.

In **React**, 18 or later:

```tsx
import { installKeyboard } from "@veynode/keyboard";
import { useKeyboard } from "@veynode/keyboard/react";

function App() {
  useEffect(() => installKeyboard(), []);   // once, at the root of the app
  const { up } = useKeyboard();             // only if a component has to know
  …
}
```

In **Vue**, in the root component:

```ts
let uninstall = () => {};
onMounted(() => { uninstall = installKeyboard(); });
onUnmounted(() => uninstall());
```

In **Svelte**, in the root component: `onMount(() => installKeyboard());`

For one element instead of the page, `avoidKeyboard(el, (px) => { … })` gives the number of pixels of it that the keyboard covers: at the start or the end of the move where the browser draws it (below), else on every frame.

With `@veynode/navigation` there is nothing to install: its `StackProvider` does it, and `StackView` / `SplitView` end above the keyboard by themselves.

| Entry point | What it holds |
| --- | --- |
| `@veynode/keyboard` | `installKeyboard`, `avoidKeyboard`, `getKeyboardState`, `subscribeKeyboard`, `typesOnScreen` (a keyboard on the screen is in use, not a hardware one), and a set of pure functions that do not touch the DOM |
| `@veynode/keyboard/react` | `useKeyboard()` |
| `@veynode/keyboard/window` | Where the window rests and how far it has been panned. Only for libraries that also move the window; apps do not need it |

| Document | When to read it |
| --- | --- |
| [RULES.md](RULES.md) | Before you write a field, a sheet or a bottom bar |
| [REFERENCE.md](REFERENCE.md) | To look up the API, how it measures and the known limits |
| [TESTING.md](TESTING.md) | After a code change, to go through it on a device |

## What it writes

| Variable / attribute | Meaning |
| --- | --- |
| `--keyboard-inset` | The height the page gives up for the keyboard, set once per move where the browser draws it (below), else animated (on iOS about 0.4s up, 0.25s down). `0px` when there is no keyboard |
| `--keyboard-safe-bottom` | Shrinks to 0 as the keyboard rises: the keyboard covers the home indicator. Pad the bottom bar by `var(--keyboard-safe-bottom, env(safe-area-inset-bottom, 0px))` and it sits right on the keyboard |
| `--keyboard-page-zoom` | On iOS, the zoom of the page in Safari's menu while that is below 100% (`0.750`): a field needs 16px as it is seen |
| `html[data-keyboard]` | Present while the keyboard is up; use it to hide the tab bar, for example. `="bar"` when it is only the bar iOS shows for a hardware keyboard, `="leaving"` on its way down where the page follows it frame by frame, so `[data-keyboard=""]` is a keyboard on the screen that stays |
| `html[data-keyboard-tight]` | Present as well while it leaves less than 200 px of the page |
| `html[data-keyboard-gliding]` | `"up"` or `"down"`, present while the browser draws the move (iOS). A bar that floats over a list then has to cover what is below it as well |
| `useKeyboard()` | `{ up, height, lift }`, for when you need to know in JS |

**Inside** an element passed to `avoidKeyboard` with a callback (`StackView` / `SplitView` are such), the two animated length variables do not change per frame: `--keyboard-inset` changes in one step, and `--keyboard-safe-bottom` takes three steps as the keyboard goes away. Variables are inherited, so changing one per frame makes the whole page tree recalculate its styles, and a large page drops frames. So put a `position: fixed` bottom bar that sticks to the window outside it, or give it a `transition`.

**On Android the system does it.** `installKeyboard` adds `interactive-widget=resizes-content` to the page's viewport tag (not on iOS), and Chrome then shrinks the page itself and scrolls to the field. The controller only publishes that the keyboard is up; `--keyboard-inset` stays unset, `html[data-keyboard]` is written. The list below is what it does on iOS.

What it does:

- **Composer at the bottom** (the chat input): it is last in the page's flex column, so it moves up when the page gets shorter. It does not need `position: fixed`.
- **Overlays**: give a sheet or a dialog `bottom: var(--keyboard-inset, 0px)` and it stands on the keyboard. When the keyboard is up for an overlay, the page behind does not move, and it does not jump when the overlay closes.
- **Fallback when the layout makes no room** (iOS): the controller works out how much the focused field still lacks to be visible, and pans the window by exactly that much, along with the keyboard. The field being typed in is always visible.
- **Focused field**: inside a scroll area it is scrolled above the keyboard (with 16px to spare) and follows the caret: when the text wraps, when the caret is moved without typing, and when content around the field changes size. Once the person scrolls away by hand, the page stays there until they type, move the caret or change field. Add `data-keyboard-field` to the field's container to bring the whole block into view (with its label), and around a field that is moved by an animation: the container has to stand still. An area marked `data-keyboard-stay` is not scrolled to the field in it: the terminal has it while the person reads further up.
- **Putting it away**: a tap on an empty part of the page, or a downward drag, puts the keyboard away (`dismissOnTap` / `dismissOnDrag` turn this off). The drag may start on the composer, its field and buttons included. A drag that is after the text of the field does not: one that scrolls or selects it, moves its caret, or starts after the finger has rested on it. Neither does one that takes a sheet along (`data-keyboard-sheet`): the keyboard goes when the sheet does. Add `data-keyboard-keep` to an area that should keep the keyboard. The controller does not put it away on a tap on a button, link or field, but iOS itself lets an ordinary button take the focus, which puts the keyboard away. For a send button that keeps the keyboard, call `preventDefault()` in its `mousedown`: in `pointerdown` alone it does not keep it on iOS.
- **Lists stay at their end**: a scroll area with `data-keyboard-scroll` that rests at its end stays there while the keyboard rises and falls, so the last chat message is always above the composer. A list under a dragging finger follows the finger. A list that contains the field being filled in (a long form) does not stay at its end; it only moves with the keyboard as far as the field needs. A chat that used to fit on one screen also stays at its end with `data-keyboard-scroll="end"`. `stickToEnd={false}` turns this off.
- **Nested scroll areas** (a list in a sheet inside a page that scrolls): the field is scrolled into view level by level, from the inside out.
- **Keyboard put away by the system while the field keeps focus** (the iPad's hide key, the Android back button): the page comes down, the focus stays, and another tap on the field raises it again.
- **Hardware / floating keyboards**: if the keyboard does not take up the bottom of the screen, the page makes no room for it. Focus and typing continue when it switches between docked and floating. With a hardware keyboard, the page also makes room for the small bar at the bottom of the iPad.
- Fields inside **Shadow DOM** are recognised too.

## Options

Pass them to `installKeyboard(options)`.

| Option | Default | Meaning |
| --- | --- | --- |
| `scroll` | `"auto"` | `contained`: the page fits on one screen and scrolls inside (an app shell). `document`: the window itself scrolls (a long article, a plain form): the page is not shrunk, the browser's own pan and scroll to the field are not undone, and only the variables are published. `auto`: decided on focus, from whether the document can scroll |
| `fit` | none | A selector that gets `height: calc(100dvh - var(--keyboard-inset))`, for when you do not want to write the CSS yourself |
| `root` | `<html>` | The element the variables are written on |
| `reveal` / `stickToEnd` / `dismissOnTap` / `dismissOnDrag` | `true` | Switches for the behaviours above |
| `motion` | the platform's keyboard curves | `{ rise, fall }`, each `{ duration, curve, lead }`. `lead` is the number of milliseconds skipped at the start, to make up for the browser reporting later than the keyboard moves (32ms on iOS) |

A `position: fixed` bottom bar outside the root container is covered by the keyboard (it sticks to the layout viewport, not the visual viewport). Use `bottom: var(--keyboard-inset, 0px)` (the constant `KEYBOARD_OFFSET`).

## Differences from native iOS

- iOS Safari does not change the layout viewport. It only shrinks `visualViewport` and pans the page up, unlike Android. The controller measures the layout height with a `100dvh` probe (`innerHeight` shrinks too, so it cannot be used), works out the height the keyboard takes, then undoes the pan with `scrollTo(0, 0)` and leaves all the room-making to `--keyboard-inset`. When the page runs edge to edge, the pan is undone to the resting position, not to 0. Do not rely on `window.scrollY` in the page.
- Do not set `interactive-widget=resizes-content` for iOS pages: iOS 27.3 then shrinks the layout itself, in one step. The title bar and the field end up right, but the page jumps instead of following the keyboard, and a list with `data-keyboard-scroll="end"` does not stay at its end (measured, iOS 27.3). Do not write it in the HTML yourself: the controller adds it where it belongs, everywhere but on iOS.
- iOS decides how far to pan at the moment of focus, from where the field is then, and reports the keyboard only about 140ms later. During `focusin` the controller moves the field near the top of the screen for a moment, so iOS finds no need to pan; it is put back once the event has been handled, and nothing shows on screen. The page then follows the keyboard's curve, without guessing the keyboard's height. When the page runs edge to edge there is also room above the window, and iOS would pull the field to the middle of the visible area, so the field is moved to the middle instead. That position needs an estimate of the keyboard's height the first time and uses the measured value after that, also when the page is opened again (it is kept in `localStorage`); a wrong estimate only moves the window briefly, by half the error.
- On iOS the browser draws the move by itself, on measured curves: the page is laid out once, and the parts that change place slide there by `transform` animations. It stays smooth while the main thread is busy. What the app itself moves by its `transform` meanwhile (a spinner, a sheet that opens or closes) goes on, and gets the keyboard's way by `translate`; what it moves by `translate` gets it by `transform`. The page is tweened in JS frame by frame instead, and a heavy one drops frames, when the window has to scroll as well, when something else sizes one of the parts or moves it in both of those ways, or when a see-through bar would slide over something that stays, or goes another way, where it is. The part of this package that does it (`glide.ts`) is loaded by itself, on iOS only; a keyboard that comes before it has arrived is followed frame by frame. Both ways set off at the same moment, once the page has been looked at. A sheet that has just opened with the field goes the rest of its way in with the keyboard, as one move: its own transition of `transform` ends there.
- Safari draws pages at 60 frames a second unless its feature flag "Prefer Page Rendering Updates near 60fps" is off; the keyboard itself moves at 120 on such screens. A page cannot change that.
- It cannot follow the finger: a native app lets you drag the keyboard down (interactive dismiss), but a web page has no access to that link between finger and keyboard. Here the keyboard goes away when the drag starts.
- Above the keyboard Safari also has a form accessory bar (previous / next / done) and the address pill, about 100pt. A web page cannot remove them, and they are not counted in `visualViewport`, so there is a gap between the composer and the keyboard. Installed as a PWA, the gap is gone.
- On a phone in landscape in Safari, the keyboard and the accessory bar take up almost the full height and leave only a few dozen pt of page; that is how the native browser is too. Hide the title bar and the rest there with `html[data-keyboard-tight]`.
- Tried on a real iPhone, in a Safari tab and as an app on the home screen: when the page sets off with the keyboard is read off recordings of one. Tested on a real Pixel 6 (Android 17, Chrome 158, Gboard) in a tab. Tested in the iPhone and iPad simulators (iOS 27.3), including the iPad's hide key, floating keyboard and hardware keyboard. Real iPads, Stage Manager, iOS before 27.3 and other Android browsers have not been tested. The checklist is in [TESTING.md](TESTING.md).
- On Android the page takes its new size in one step as the keyboard starts to move, instead of moving with it, and a downward drag does not put the keyboard away. Both are what the system does by default, and we leave them.

## Pitfalls

- If a field's font size is below 16px, iOS zooms the whole page on focus and does not zoom back by itself. A style with `font: inherit` overrides the global rule, so write `font-size` again in the same rule.
- Do not use `flex-direction: column-reverse` with a sticky title bar for a chat list: on iOS 27.3, when a page is remounted as the screen rotates, the title bar's content goes blank and only comes back after a scroll.
- While someone has pinched in (the visual viewport is narrower than the layout) nothing is treated as a keyboard, so the page does not jump around. `visualViewport.scale` is not asked: the page zoom of Safari's menu is in it as well.
- To detect a keyboard, check whether the user is editing: it only counts as a keyboard when a text field is focused and the viewport has shrunk by more than 24px. Toolbars showing or hiding and the address bar resizing are all below this value.
- Fields with `inputmode="none"`, `readonly` or `disabled`, checkboxes and buttons do not bring up the keyboard and take no part in the logic above.
