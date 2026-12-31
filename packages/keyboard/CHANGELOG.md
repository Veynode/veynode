# Changelog

## 0.2.0

- iOS: the page sets off as soon as iOS tells of the keyboard. 0.1.1 waited 45 ms, which left the field behind the keyboard for some frames.
- iPhone Duo: folding or opening it is not taken for a keyboard. iOS 27.3 then tells a height of 0 or less for the visible part of the page.
- iOS: a tap into an editor that has text no longer scrolls the text away and back before the caret is where the tap put it. Mark the editor's scroll area with `data-keyboard-text`.
- iPhone, an app on the home screen: back from another app the field no longer lies under the bar with the arrows and ✓ where iOS brings only that and not the keyboard that was there before.
- iPad: after a turn, and in a window smaller than the screen, the room stays that of the bar of a hardware keyboard where iPadOS 27.3 tells a wrong height of it. In such a window the field may get the focus anew to have the height told again, which the page does not hear of.
- iPad: turned with the keyboard on the screen up, the field loses the focus, which the page does not hear of until the person goes elsewhere. `writesIn()` is the field meanwhile.
- `hasScreenKeys()`: as `typesOnScreen()`, but false too with a hardware keyboard while the height in a window of an iPad is in doubt.
- Android: the divider of a split screen is not taken for a keyboard, and a turn with the keyboard up leaves no wrong height behind. `turnedRest()` is the pure function for it.

## 0.1.1

- iPad: no empty strip over the bar of a hardware keyboard once it takes the place of the keyboard on the screen. iPadOS 27.3 then tells some 40 to 80 px more than the bar takes. In a window smaller than the screen nothing changed.
- The README says what the package and Safari's own `interactive-widget=resizes-content` do together, as measured: the layout makes room in one step, and a list does not stay at its end. 0.1.0 said that room was made twice.

## 0.1.0

The first version on npm.

- What the page reads and writes is named after the keyboard: `--stack-keyboard` is `--keyboard-inset`, `data-stack-keyboard` is `data-keyboard`, `data-field` is `data-keyboard-field`, and all others begin with `--keyboard-` and `data-keyboard-`.
- `KEYBOARD_CSS` no longer sizes `#root`: name the element that shrinks as `fit`.
- `useKeyboard()` works with React 18.

## Before that, in Veynode

- iOS: a page that is left with the keyboard up goes down with it as it slides away, on a push as on the way back. All in it leapt down in one frame, as what the app moves was taken as a whole.
- iOS: what breaks into the way up no longer has the page leap or hang: a finger on the page, a dialog that takes the focus, an animation of ours that somebody else cancels, another height of the keyboard, a turn of the phone. A page scrolled by hand meanwhile stays where it was scrolled to.
- iOS: landing styles and lays out the page twice on the way up, not four times, and once on the way down, not twice.
- iOS: the page sets off together with the keyboard. It gives an empty field the focus itself as the finger leaves it, and goes by the time the keyboard took to come before. The page is laid out anew only once all has arrived: before, a list that follows its end could scroll on meanwhile and leap back. `data-keyboard-own-tap` on a field leaves the tap to iOS.
- iOS: in a Safari tab the browser draws the move again. What holds a view still with a scroll-driven animation was taken for one that turns, and nothing in it was moved.
- iOS: back from another app with the keyboard up the page stays where it was. iOS first tells of no keyboard, so the field dropped to the bottom, was panned up with the whole window and glided back. In a Safari tab iOS then leaves the bar over the keys out for good, and the field ended up behind it.
- iOS: an app on an iPhone's home screen makes room for the bar iOS shows with a hardware keyboard, of which it does not tell the page.
- iOS: the page no longer trails the keyboard. On the way up it is laid out twice before it sets off, not four times, and it is there when the keyboard is. On the way down it makes up for the frames that iOS did not draw.
- iOS: the arrows over the keyboard no longer make the page jump by up to 118 px and glide back. iOS looks for the field only 65 to 130 ms after they gave it the focus: it is held out of the keyboard's way until then, with a still copy in its place.
- iOS: the browser draws the move of a page whose content fits, too. The empty box that keeps the bottom inset there (`INSET_SPACER_ATTRIBUTE`, `PageScroll` has it) was taken for a see-through bar, and a composer in the middle of the page first dropped by half the inset.
- A drag down that takes a sheet along (`data-keyboard-sheet`) leaves the keyboard until the sheet goes. On iOS the sheet fell with the keyboard instead of following the finger, and was gone in one frame.
- iOS: a sheet that is still on its way in as the keyboard comes goes the rest of it with the keyboard, in one move. It leapt up by half the way in one frame, or back and forth.
- iOS: an app on the home screen that is drawn under the status bar is not taken for a page that scrolls the window.
- iOS: with the page made smaller in Safari's menu the page makes room for the keyboard too, and a field no longer zooms it in. `--keyboard-page-zoom` is for the `font-size` of fields; `KEYBOARD_CSS` has it. `measureKeyboard` is told `pinched`, not the `scale`.
- The keyboard restyles a page twice instead of a dozen times: a box of `avoidKeyboard` with a callback keeps its own values from the start of the rise. `--keyboard-height`, which nothing read, is gone; `getKeyboardState().height` has the number.
- A scroll area's `scroll-padding-bottom` counts, for a bar that lies over its end.
- An area that was scrolled is let go of once it has left the page.
- A textarea that the keyboard made lower shows the line of its caret.
- `html[data-keyboard-tight]` while the keyboard leaves less than 200 px of the page.
- A page behind a sheet no longer makes room for a moment as the sheet closes with the keyboard up.
- iOS: a page behind a sheet keeps its bottom inset from the first moment the keyboard goes. In an app on the home screen a list at its end stood 34 px above it once the sheet was closed with a tap beside it.
- iOS: a tap on a field that got the focus from code, and so no keyboard, no longer pans the window.
- iOS: the page makes room for the keyboard of a field in an `<iframe>` too. `fieldMiddle()`, `typingInFrame()`: what the page in the frame needs for it.
- A scroll area marked `data-keyboard-stay` is not scrolled to the focused field in it.
- iOS: a scroll area with the focused field in it no longer jumps to its start when the keyboard is put away and the field keeps the focus.
- iOS: the browser draws the move with the keyboard now, by `transform` animations, instead of a layout per frame. It stays even while the page is busy. `--keyboard-inset` and the callback of `avoidKeyboard` change once per move then.
- iOS: a tap or drag that puts the keyboard away moves the page before the field loses the focus, so the page no longer sets off late.
- iOS: a field no longer shows near the top of the screen for a frame, now and then, as it takes the focus.
- A downward drag that starts on the composer, on its field or a button, puts the keyboard away as well.
- iOS: with the keyboard up a finger no longer drags the window along where nothing scrolls.
- Android: the system makes the room now. The controller adds `interactive-widget=resizes-content` to the viewport tag there and no longer takes the keyboard over with `virtualKeyboard`, which left the foot of the page covered on Android 17. `ANDROID_KEYBOARD_MOTION`, `keyboardWentAway` and the `overlay` input of `measureKeyboard` are gone.
- `html[data-keyboard]` is written also where the browser makes the room.
- `html[data-keyboard="bar"]`: it is only the bar iOS shows for a hardware keyboard, so there is no need to hide anything for it. `="leaving"`: it is on its way down, and what was hidden for it can come back.
- `[data-keyboard-behind]` marks a page while the keyboard is there for a sheet over it.
- The caret stays in view when it moves without typing, and when content around the field changes size. A page scrolled away by hand is left alone.
- A page behind a dialog that marks it `aria-hidden` stays still, as an `inert` one does.
- `typesOnScreen()` tells the keyboard on the screen from a hardware one, so that Return can be a new line on one and send on the other.
- A form scrolled to its end no longer carries the focused field out of view as the keyboard comes up.
- A field brought into view stays clear of sticky bars in its scroll area; going back to an earlier field used to put it behind the title bar.
- A field taller than what the keyboard leaves shows the line with the caret, not its top.
- A field in a sticky bar no longer makes the rows behind it scroll, and one among the rows of a chat at its end is no longer carried away.
- Nested scroll areas share the distance to a field; an area above the keyboard is left alone; a scroll under way stops when the focus moves on.
- Layouts that make no room follow the field after the keyboard got lower, or when the focus goes to a field further up.
- Going from a field in a sheet straight to one on the page behind it makes room on that page.
- Its own package, taken out of `@veynode/stack/keyboard`. `useKeyboard` is in `@veynode/keyboard/react`. See REFERENCE.md.
- iOS no longer pans the page at focus, so nothing jumps up and settles back. The keyboard's height is not guessed and nothing is stored.
- `avoidKeyboard(el, apply?)`: keeps one element clear of the keyboard. `StackView` and `SplitView` use it, so a page inside them needs no CSS for the keyboard, and large pages keep their frame rate.
- A focused field is visible even when the layout makes no room (iOS).
- `scroll: "document"` for pages the window itself scrolls.
- Scroll areas marked `data-keyboard-scroll` stay at their end as the keyboard comes and goes.
- A keyboard put away while a field keeps focus lowers the page. iPad: hide key, floating and hardware keyboards.
