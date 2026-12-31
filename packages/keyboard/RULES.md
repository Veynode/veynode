# Mobile keyboard rules

Read this before you write a field, an overlay or a bottom bar, or change this package. The API and options are in [REFERENCE.md](REFERENCE.md), the manual regression checklist in [TESTING.md](TESTING.md).

**Who does it**: `stack` = `@veynode/keyboard` or `@veynode/navigation` already does it, so the page must not do it again; `page` = up to whoever writes the page or component.

**Evidence**: `measured` = measured in Safari in the iOS 27.3 simulator, or on a real Pixel 6 (Android 17, Chrome 158) where it says so; `earlier` = measured before this package, also on a real Pixel 6; `simulated` = only automated tests against a simulated browser; `[n]` = source at the end; no mark means a design choice.

## 1. Principles

1. **The line being typed is always visible.** When another rule conflicts with this one, this one wins.
2. **The keyboard takes a rectangle, not a height.** Each container gives up only the part where it overlaps the keyboard, and does not move if there is no overlap [1].
3. **Make room for the same space only once.** If an ancestor has made room, its children do not; if the browser has shrunk the layout, the page is not lifted again.
4. **Move only what has to move.** Scroll the shortest distance; a visible field does not move; the title bar, the sidebar and the page behind an overlay do not move.
5. **Measure in one place, use everywhere.** Only the controller reads `visualViewport`; pages use the CSS variables or `useKeyboard()`.
6. **Do not guess the device.** Decide by whether the keyboard has appeared, not by screen width, `pointer: coarse` or model. An iPad has a soft keyboard too, and a phone can have a hardware keyboard.
7. **Going away matters as much as appearing.** Afterwards the layout and scroll position must be where they belong, with no blank space or misalignment.
8. **The keyboard can change at any time.** Halfway up, the user may switch fields, change keyboard type, rotate, go to the background or go back. Each step continues from the current position and does not restart.

## 2. What each browser does

| Environment | When the keyboard appears | What we do |
| --- | --- | --- |
| iOS Safari, default (= `resizes-visual`) | The layout does not change, `visualViewport` shrinks, and the window is panned to show the field (measured: 714 → 384, pan 330) | Make room ourselves and undo the pan |
| iOS 27.3, `resizes-content` | The layout shrinks, the window is **still** panned by 324, and `visualViewport.height` is also reported 98 px too small (measured; a report in the WebKit bug also says it misbehaves [2]). A page that scrolls as a whole ends right, after about 400 ms out of place (measured) | **Do not use** |
| iOS 27.3, `overlays-content` | Nothing shrinks or pans, the keyboard simply covers the field, and the page **gets no height at all** (measured) | **Do not use** |
| iOS 27.2 and earlier | Ignores `interactive-widget` [2] | Same as the first row |
| Android Chrome, default | Only `visualViewport` shrinks; `dvh` and `position: fixed` do not change and get covered [3]. The window is panned: the title bar leaves the screen, and a composer standing on the bottom inset is half covered (measured, Pixel 6) | Not used |
| Android Chrome, `virtualKeyboard.overlaysContent` | Nothing shrinks; the height is read from `boundingRect` [4]. On Android 17 that is 25 px short: it leaves out the bar with the gesture handle (measured, Pixel 6) | **Do not use** |
| Android, `resizes-content` | The layout itself shrinks and `dvh` follows [3], in one step; the browser scrolls to the field; right with the emoji keyboard and the autofill bar too (measured, Pixel 6) | Preferred; the lift is 0 |
| Anything that ignores the tag | `visualViewport` shrinks | Make room ourselves |

Conclusion: **the system makes the room on Android, we do on iOS.** Leave `interactive-widget` out of the HTML, because iOS reads it too; the controller adds it everywhere else. Write only `width=device-width, initial-scale=1, viewport-fit=cover`. An app that is not to be zoomed adds `maximum-scale=1, user-scalable=no`; Safari only takes from it that it does not zoom to a field with letters under 16 px, and needs a script against the rest: `preventDefault()` on `gesturestart` for two fingers, and on the second `touchend` for a double tap.

## 3. Where the field is decides what to do

Read from the top and take the first row that fits.

| The field is in | What keeps it visible | What the page has to write |
| --- | --- | --- |
| A composer at the bottom of the page (chat) | The page gets shorter and the composer moves up by itself | Put it last in a vertical flex, without `position: fixed`; use `<PageScroll anchor="end">` for the list |
| A page that scrolls (form, settings) | The controller scrolls every level it is in | Add `data-keyboard-field` around the field, so the label and the error show with it. One that an animation moves needs it on any page, on a box that stands still |
| A bar stuck to the top or bottom (search field) | It is already visible; the list does not move | Use `position: sticky` |
| A bottom sheet or centred dialog | `OverlayHost`, or the styles of `packages/ui`, keep the whole thing above the keyboard | Let only the body scroll; keep the title and buttons fixed at the two ends of the overlay |
| A floating layer you position yourself (`position: fixed`) | Nothing | `bottom: var(--keyboard-inset, 0px)`, and subtract the same value from the maximum height |
| A whole surface you lay out yourself (editor, terminal) | Nothing | Call `avoidKeyboard(el, apply)` on it |
| An article where the whole page scrolls | The browser itself | Nothing (`scroll: "document"`) |
| An `<iframe>` | The page makes room once the keyboard is there, and the frame gets shorter with it | Two things only the page in the frame can do: hold its field at `fieldMiddle()` while it takes focus, or iOS pans the window to it; and say when a field gets and loses the focus (`typingInFrame`), or the room goes only once the keyboard has gone. `apps/git/src/page/keyboard.ts` does both |
| Something that takes keys but wants no soft keyboard (the key receiver of a remote desktop) | — | `inputMode="none"` |

## 4. Rules

### A. Measuring

- **A1** Read the layout height from a `100dvh` probe, not `innerHeight`: on iOS that shrinks with the keyboard (measured). `stack`
- **A2** It is a keyboard only if all three hold: a field is focused, there is no pinch zoom, and the height changed by more than the threshold. Base UI decides the same way, Vaul looks only at the height difference, and both use 60 px [6][7]; we use 24 px, because we have to recognise the small bar of a hardware keyboard. `stack`
- **A3** When the width changes (rotation, split screen), take a new base height; Android first reports the old height, then the new width (earlier). `stack`
- **A4** In split screen and Stage Manager, use the **intersection** of keyboard and page, not the full keyboard height [1]. `stack` (iPad with several windows not tested)
- **A5** Client coordinates must include the window's offset; do not assume `scrollY` is 0. `stack`
- **A6** On an iPhone a viewport of 0 px or less is no keyboard: once an iPhone Duo has been folded or unfolded, iOS tells of one (0 or -33554432) for as long as no keyboard is up, also with a field in use (measured, iOS 27.3). On an iPad less than none is a window being picked up, and counts. `stack`

### B. Layout

- **B1** The app shell has a fixed height and scrolls inside; `html, body` do not scroll. `page`
- **B2** Take the lift only from `--keyboard-inset`; do not subtract `visualViewport.height` again yourself. `page`
- **B3** When the keyboard covers the bottom safe area, the safe-area padding goes to zero; the two must not be added up. `stack`
- **B4** When the keyboard rises, the bottom tab bar stays underneath it; only bars related to the current input come up with it. `stack` (`tabBar` of `StackView`)
- **B5** A phone in landscape may have only a few dozen points of height left, or even none (measured). While less than 200 px are left there is `html[data-keyboard-tight]`: hide everything there but the line being typed (the title bar unless the focus is in it, rows under the field, margins); do not squeeze the field. `page`
- **B6** Do not put keyboard rules inside width breakpoints, or the iPad is missed (earlier this had to be fixed twice). `page`
- **B7** When the keyboard is up, Safari's address shrinks to a small bar above the keyboard, and its **whole row** swallows taps: the page gets no events at all (measured on iOS 27.3). So do the lowest 18 px of the page above it, and the tap puts the keyboard away: keep buttons 20 px clear of the bottom while `html[data-keyboard]` is there, and give a bar whose height changes with it a solid background, or the move is laid out frame by frame. Buttons and fields must stay clear of `--stack-inset-bottom`. Put a field that grows in a page that can scroll, with `data-keyboard-field` around it, so that the buttons stay above with it. `page`
- **B8** iOS's keyboard is clear glass with round corners, on an iPhone with a bar of glass over it: the page's own ground must go on behind both, by something that lays nothing out (a shadow of the page on wide layouts). `page`

### C. Bringing the field into view

- **C1** Leave 16 px above and below and scroll the shortest distance; stay clear of bars stuck to the top and bottom. `stack`
- **C2** If it fits, show the field with its label; if not, only the field; if that does not fit either, the line with the caret. What belongs under the field and has to show with it is the `scroll-margin-bottom` of its `data-keyboard-field`. `stack`
- **C3** Nested scroll areas share the distance from the inside out; first count how far the inner one has already scrolled. `stack`
- **C4** When the field changes while the keyboard is up (∧ ∨, Tab, a tap), the new field must be brought into view too, and an unfinished scroll for the previous one must stop. `stack`
- **C5** When the field grows while typing, the caret line must stay visible. `stack`
- **C6** The caret can also leave the view without typing: holding space to move the caret, dragging a selection, an error message being inserted, an image finishing loading. Similar libraries listen for selection and layout changes [8]. Once the person has scrolled away by hand, leave the page there until they type, move the caret or change field. `stack`
- **C7** Do not call `scrollIntoView()` yourself; it scrolls the window as well. When needed, use `focus({ preventScroll: true })` and leave the rest to the controller. `page`
- **C8** Password and one-time-code fields get an extra system bar above the keyboard, so do not put buttons right against the keyboard. Ionic leaves an extra 50 px for this [9]. `page`

### D. Chats and lists

- **D1** A list that rests at its end moves up with the keyboard; one stopped in the middle does not move, so reading is not interrupted. This matches `whenAtEnd` in react-native-keyboard-controller [10]. `stack`
- **D2** Treat a growing composer by the same rule: a list at its end stays at its end, any other does not move. `page`
- **D3** While a reply is streaming, the keyboard opening or closing must not change the decision on whether the list is at its end. `page`
- **D4** When a message just sent has been pushed to the top with blank space below it, the keyboard uses up the blank space first and does not push the message further up [10]. `page`
- **D5** After sending, the keyboard stays up and the focus stays in the composer. If the keyboard was away, it stays away. `page`

### E. Animation

- **E1** Follow the system keyboard's curve: iOS 400 ms up, 250 ms down. A page that could not set off with it catches up on the way and is there when the keyboard is. On Android the page changes size in one step, as the system has it. `stack`
- **E2** Move in one direction only: on the way up, do not overshoot and fall back, and do not move a little first and then wait. `stack`
- **E3** When the target changes midway, continue from the current position. `stack`
- **E4** With "Reduce motion" on, go straight to the end position. `stack`
- **E5** Let the browser draw the move: lay out once and slide by `transform`, so that a busy page stays smooth. An app that moves the same parts itself during it takes that away, unless by `translate`, which adds up. `stack`
- **E6** Do no large reflows during the keyboard animation: on large pages use the `avoidKeyboard` callback, not a variable that is inherited. `page`

### F. Putting it away and keeping it

- **F1** (iOS; on Android the system decides: a tap and the back button do, a drag does not) A tap on empty space or a downward drag puts it away; a sideways drag or a pinch zoom does not. The drag may start on the composer, its field included; one that is after the text (scrolling the field, selecting, moving the caret, a finger that rested first) does not. `stack`
- **F2** On a tap on a button, a link or another field, the **controller** does not put the keyboard away, but **iOS itself does**: a tap on an ordinary button takes the focus away and the keyboard goes down (measured). `page`
- **F3** For buttons that must keep the keyboard (send, bold, emoji), call `preventDefault()` in `mousedown`: the focus is never lost, and `click` still fires (measured on iOS 27.3). In `pointerdown` alone it is not enough there: the field loses the focus right after `mousedown`. `page`
- **F4** Do not rely on calling `focus()` after `click` to repair it: that loses the focus and then takes it again (measured), and any interface that depends on focus flickers. `page`
- **F5** The system puts the keyboard away but the focus stays (the iPad's hide key, the Android back button): the page comes down, and another tap on the field raises it again. `stack`
- **F6** A web page cannot make the keyboard follow the finger down; do not half-imitate it. `stack`

### G. Bringing it up

- **G1** iOS shows the keyboard only when focus happens **synchronously** in a touch event [6]. If you wait for a request or an animation before calling `focus()`, you get focus without a keyboard. One dialog that leads to another opens it with `replace`: closing the first goes back in the history, and what comes after that is no longer in the tap. The first tap on a field that did get its focus too late is made a focus like any other, or iOS would pan the window (`stack`). `page`
- **G2** Do not focus automatically on entering a page. Do it only when typing is the one thing to do there (search, create, one-time code). `page`
- **G3** Do not bring up the keyboard during the animation that pushes a page. If you must, use `preventScroll`. `page`
- **G4** Do not call `focus()` on a field while the keyboard is still going down: iOS may shift the whole page by 160 to 330 px for a few tenths of a second (measured, for a `focus()` from code; a tap did not do it). Keep the focus instead, as in F3. `page`

### H. The field itself

- **H1** The font size is at least 16 px at **every width**, or iOS zooms the page: 14 px zooms to 1.14x, 15 px to 1.07x, 16 px does not zoom (measured, iPhone in landscape). Once zoomed, the controller takes it for a pinch zoom and **no longer makes room**. With the page made smaller in Safari's menu (85%, 75%) it is 16 px as it is seen, so divide by `--keyboard-page-zoom`: `max(16px / var(--keyboard-page-zoom, 1), 1rem)`. Do not write "16 on phones, 14 on desktop": an iPad and a phone in landscape both count as wide screens. `page`
- **H2** Pick the right keyboard with `type` / `inputMode`: `email` for email, `url` for URLs, `tel` for phone numbers, `inputMode="numeric"` plus `autoComplete="one-time-code"` for one-time codes. Do not use `type="number"` for postcodes or card numbers [18]. `page`
- **H3** Say what the return key does with `enterKeyHint`: `send`, `search`, `next`, `done`, `go`. `page`
- **H4** Commands, code, user names: `autoCapitalize="none" autoCorrect="off" spellCheck={false}`. `page`
- **H5** Sending with return must not fire while an input method is choosing a word: check both `isComposing` and `keyCode === 229`. When return confirms Pinyin in Safari, `isComposing` is `false` [11], so checking only that sends an unfinished message. `page`
- **H6** On a soft keyboard, return inserts a line break and a button sends; on a hardware keyboard, return sends and Shift+return inserts a line break. A soft keyboard has no convenient Shift+return. `page`
- **H7** During composition, do not rewrite the field's value, and do not let it lose focus or be rebuilt. `page`

### I. Overlays, menus, navigation

- **I1** A keyboard in an overlay lifts only the overlay; the page behind does not move. `stack`
- **I2** The maximum height of an overlay is worked out from the space left above the keyboard, so its buttons can always be reached. One with a field over a list keeps its place and its height: the keyboard lies over the end of the list, which gets that much more room under it (`data-tall` on `DialogScroll`). `stack` (`OverlayHost`, and `Dialog`, `Sheet`, `Drawer` in `packages/ui`)
- **I3** Opening a menu while the keyboard is up: if it needs no typing, put the keyboard away first and then position the menu, or keep the keyboard and open the menu only within the visible area. Do not position it while the keyboard is going down. `page`
- **I4** Leaving a page, closing an overlay, switching tabs: blur first, and do not bring the keyboard back automatically on return. `stack`
- **I5** Selecting text or dragging the caret handle does not trigger the edge swipe back. `stack`
- **I6** When focus goes straight from an overlay to a field in the page behind, the page must make room again. `stack` (simulated)
- **I7** In a drawer that can be dragged away, a downward drag at the top of its content belongs to the drawer and does not put the keyboard away; once the content is scrolled it does (measured). Mark the drawer with `data-keyboard-sheet`, as `Dialog` and `Drawer` in `packages/ui` are, and give it a visible way to close. `page`

### J. System changes

- **J1** The keyboard's height can change midway (emoji, dictation, suggestion bar, another language); follow the new height and do not treat it as going away. `stack`
- **J2** After a rotation, recalculate from the new size and leave no old lift behind. `stack`
- **J3** Going to the background and back: iOS first blurs, then restores the focus and the keyboard, and reports a few transitional heights in between (measured 484 → 411 → 384). `blur` does not mean the user has finished typing; do not submit, clear or show validation errors at that point. `page`
- **J4** iOS 26 has a bug that leaves the viewport a few pixels off after the keyboard goes away, and the bug report is still open [12]. Put the window back after the keyboard goes away; do not patch it page by page. `stack`
- **J5** When switching very quickly between different types of keyboard, `position: fixed` elements may move up by as much as 72 px until the keyboard goes away, and no script can bring them back (measured). The same when an iPad is turned with the keyboard up: there the field loses the focus, which ends it, but not when the iPad only turns the page back and forth for a picture of it as another app is opened (within 145 ms, measured). With a hardware keyboard it keeps it, and only where Safari's bars have moved the page (69 px, measured) it loses it for 300 ms, once the window has settled: earlier the page moves again. Do not put anything important at the top with `fixed`. `page`

### K. Hardware, floating and split keyboards

- **K1** Treat floating and split keyboards as "no keyboard"; that is the native default too [13]. `stack` (split not tested)
- **K2** For a hardware keyboard, make room only for the height of the bar at the bottom. An iPhone does not tell the page of that bar when a field gets the focus (measured on iOS 27), so in a home-screen app it is taken to be there when a tap on a field brings no keyboard, or a key is pressed without one. In Safari it lies on the address bar and hides nothing. An iPad whose keyboard on the screen has just made way for the bar tells 40 to 81 px too much half a second later (measured on iPadOS 27.3): then the bar counts as high as it is. After a turn it tells up to half of the screen for the bar (470 of 834 px, measured), with each new focus again, until the person leaves the app: that one height counts as the bar's, and any other as a keyboard's. In a window smaller than the screen no height can be trusted that comes after it was moved, resized, or got another keyboard: iOS takes its place on the screen off twice, tells of a moment in between, or of nothing, and mostly does not take that back (149 px for a bar of 68, 0 and -112 px in sight, measured on iPadOS 27.3). Only the height after a new focus is right. So until iOS has been quiet for 700 ms the room is what it tells, with at least 120 px of the page left in sight, and of two heights that follow none the first counts; then the field gets the focus anew, unheard by the page, and what iOS tells next counts. Was the last certain height one of a keyboard on the screen, and the window picked up or resized, another field nobody sees has the focus in between: the keyboard does not move for that. Otherwise no field has it for a moment, as with only the bar iOS tells nothing after the other way, or another wrong height. If nothing is told then either, the room is that of the bar. It waits while the person types, has a finger down or puts a word together. `stack`
- **K3** With a hardware keyboard, shortcuts, arrow keys and Tab order must all work; do not drop them because the screen is narrow. `page`
- **K4** A word that is still being put together (Pinyin, with a hardware keyboard) stays with its field on an iPad, whoever takes the focus: iOS gives it back at the next key, also on a page without any script, and once the field is gone the keys go nowhere until the person leaves the app (measured on the iPadOS 27.3 simulator). `blur()`, `readOnly`, `disabled` and `execCommand` do not end it. Nothing to be done from a page.

### L. Terminal and remote desktop

- **L1** A soft keyboard lacks Esc, Tab, Ctrl and arrow keys: put a row of keys above the keyboard, each keeping the focus as in F3. `page`
- **L2** The terminal recalculates its rows from the new height, but tells the remote end once, after the keyboard has settled; do not send a size on every frame. On iOS a program that has the whole screen (an agent, an editor) keeps its size: the picture moves up as in L3, or the program would cut its dialogs and draw everything again each time. `page`
- **L3** Remote desktop **does not change the remote resolution**; it only pans the picture to keep the remote cursor in the visible area. `page`
- **L4** The field that receives the keys must really be within the picture (it may be transparent), not off screen: iOS pans the window to find it. `page`
- **L5** The field must not stay empty all the time: some soft keyboards send no event for delete in an empty field. Read `beforeinput` / `input`; do not rely on `keydown` alone. `page`

### M. Accessibility

- **M1** A focused control must not be completely hidden by our own fixed bars or overlays; this is 2.4.11 in WCAG 2.2 [17]. The standard does not say whether the system keyboard counts; we hold ourselves to the same requirement. `page`
- **M2** While somebody has zoomed in, do not fight them over the window position. `stack`
- **M3** With a larger system font size, the order in C2 must still hold. `page`
- **M4** Link error text to its field with `aria-describedby`, and put it inside `data-keyboard-field`. `page`

The chat composer (`Composer` in `packages/ui`) already follows F3, H3, H5 and H6 and can be used as a model. The styles in `packages/ui` keep the font size of every field at 16 px or more on iOS (H1), so single components need not deal with it.

## 5. Similar solutions

| Solution | How it works | What we learned / do not copy |
| --- | --- | --- |
| UIKit `keyboardLayoutGuide` [1][13] | The keyboard is a layout guide, animated automatically | Learned: `avoidKeyboard` is modelled on it |
| react-native-keyboard-controller [8][10] | Separate components by scenario: chat, form, a bar on the keyboard | Learned: chats and forms follow two sets of rules (D1, C6) |
| Android Insets [14] | The keyboard is a kind of system inset, with a callback per frame | Learned: consume the same inset only once |
| React Aria [15] | On iOS it locks page scrolling, overrides `focus()` and scrolls to the field itself | Not copied: overriding the global `focus()` affects too much |
| Vaul [7] | Changes the drawer's `height` and `bottom` by the height difference | Not copied: it handles only the drawer, and the page still needs its own solution |
| Base UI Drawer [6] | At the end of a touch it moves the field off screen before focusing it, so iOS does not pan | Same idea; we do it in `focusin` and do not intercept the tap |
| Ionic [9] | On focus, a cloned fake field takes the field's place | Not copied: it conflicts with controlled components |
| Capacitor [16] | The native layer resizes the WebView directly | Usable if we wrap the app in a native shell later; not available on the web |

We found no web solution that handles pages, chats, overlays and switching fields together, so we keep using our own controller.

## 6. Acceptance

After changing keyboard code, run `bun run test packages/keyboard` and name the items of [TESTING.md](TESTING.md) that the change can affect. Going through all of them, with at least every column here, is for the person, before a release:

| Device | Orientation | Keyboard | Position | Interruption |
| --- | --- | --- | --- | --- |
| iPhone tab, home-screen app; iPad; Android Chrome | Portrait, landscape | Text, numbers, Pinyin, emoji, hardware, floating | Topmost, lowest, very tall multi-line, in an overlay, chat at its end and in the middle | Switch fields, rotate, go back, go to the background, open and close quickly |

Look for four things in the screenshots: whether the line being typed is there; whether the action buttons can be reached; whether anything moved that should not have; whether everything is as before once the keyboard is gone.

A change for iOS is tested in the simulator, one for Android on a real device. The simulator does not tell how many frames a real iPhone draws, and its keyboard sets off some 50 ms earlier: times come from recordings of a real one. Say in the report which one you used.

## Sources

Consulted on 2026-12-22.

1. Apple, [Keep up with the keyboard (WWDC23)](https://developer.apple.com/videos/play/wwdc2023/10281/)
2. WebKit, [259770: Implement the interactive-widget property in the viewport meta tag](https://bugs.webkit.org/show_bug.cgi?id=259770) (marked as fixed; comments say it takes effect from iOS 27.3 beta and that `resizes-content` misbehaves)
3. Chrome, [Viewport resize behavior](https://developer.chrome.com/blog/viewport-resize-behavior)
4. Chrome, [VirtualKeyboard API](https://developer.chrome.com/docs/web-platform/virtual-keyboard)
5. W3C, [VirtualKeyboard API draft](https://www.w3.org/TR/virtual-keyboard/)
6. Base UI 1.6.0, [DrawerVirtualKeyboardProvider](https://app.unpkg.com/@base-ui/react@1.6.0/files/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.mjs)
7. Vaul, [index.tsx](https://github.com/emilkowalski/vaul/blob/main/src/index.tsx)
8. react-native-keyboard-controller, [KeyboardAwareScrollView](https://kirillzyusko.github.io/react-native-keyboard-controller/docs/api/components/keyboard-aware-scroll-view)
9. Ionic, [scroll-assist.ts](https://github.com/ionic-team/ionic-framework/blob/main/core/src/utils/input-shims/hacks/scroll-assist.ts)
10. react-native-keyboard-controller, [Building a chat app](https://kirillzyusko.github.io/react-native-keyboard-controller/docs/guides/building-chat-app)
11. Chrome, [IME-safe enter-to-submit](https://developer.chrome.com/docs/modern-web-guidance/guides/forms/ime-safe-enter-submit); WebKit, [165004](https://bugs.webkit.org/show_bug.cgi?id=165004)
12. WebKit, [300523: REGRESSION (iOS 26): Safari on iPhones with Dynamic Island shifts the viewport upward when scrolling or closing the keyboard](https://bugs.webkit.org/show_bug.cgi?id=300523)
13. Apple, [Adjusting your layout with keyboard layout guide](https://developer.apple.com/documentation/uikit/adjusting-your-layout-with-keyboard-layout-guide)
14. Android, [Control and animate the software keyboard](https://developer.android.com/develop/ui/views/layout/sw-keyboard)
15. React Aria, [usePreventScroll.ts](https://github.com/adobe/react-spectrum/blob/main/packages/react-aria/src/overlays/usePreventScroll.ts)
16. Capacitor, [Keyboard](https://capacitorjs.com/docs/apis/keyboard)
17. W3C, [Understanding 2.4.11 Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)
18. MDN, [`<input type="number">`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/number)

The body of the keyboard page in Apple's Human Interface Guidelines could not be read, so it is not cited here.
