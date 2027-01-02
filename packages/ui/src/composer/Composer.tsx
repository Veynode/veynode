import {
  useRef,
  useState,
  type ClipboardEventHandler,
  type KeyboardEventHandler,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import { flushSync } from "react-dom"
import { ArrowUpIcon, PlusIcon, SquareIcon } from "lucide-react"
import { cn } from "cn"

import { useIsMobile } from "../hooks/use-mobile"
import { useControllableState } from "../lib/use-controllable-state"
import { motion, transitions } from "../motion"
import { enterSends } from "./enter-sends"
import { useLowering } from "./grow"
import { type Mark, Marks } from "./Marks"
import { takeOffer } from "./take-offer"
import { useComposerStacked } from "./use-composer-stacked"
import { useOfferFits } from "./use-offer-fits"
import { useShine } from "./use-shine"

export type ComposerProps = {
  placeholder: string
  /** Words it offers while it is empty, in place of `placeholder`: Tab takes them, or the button at their end. */
  suggestion?: string | undefined
  /** Called with the trimmed words when the person sends. The composer then clears itself. */
  /** False: it was not sent, and the words stay. */
  onSend?: ((text: string) => void | false) | undefined
  /** The words, when something besides the person changes them too. */
  value?: string | undefined
  onValueChange?: ((text: string) => void) | undefined
  /** It can be sent as it is. Default: when there are words. */
  canSend?: boolean | undefined
  /**
   * Someone is at work: while there is nothing to send, the send button stops them instead. There is never a second
   * button beside it.
   */
  onStop?: (() => void) | undefined
  /** Hears each key first; `preventDefault` keeps it from the composer. */
  onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement> | undefined
  /** At each key and wherever the caret is put: the field with its words and what is selected. */
  onCaretChange?: ((field: HTMLTextAreaElement) => void) | undefined
  onPaste?: ClipboardEventHandler<HTMLTextAreaElement> | undefined
  /** The list the words choose from while it is open: its id, and that of the option Enter would take. */
  list?: { id: string; option: string } | undefined
  /** Files are held over the chat: it shows that they come here when they are dropped. */
  dropping?: boolean | undefined
  /** Gives the + what it opens: the trigger of a menu or a dialog, drawn as this button. Without it there is no +. */
  add?: ((button: ReactElement) => ReactNode) | undefined
  /** Stands before the send button: one small thing, as the words have what is left of the line. */
  end?: ReactNode
  /** The send button wears the Bot's tone. Default Veynode blue. */
  sendColor?: string | undefined
  /** Anything that sits on top of the words inside the capsule (a reply plate, files). */
  top?: ReactNode
  /** The field, for who has to know where the words are. */
  editorRef?: RefObject<HTMLTextAreaElement | null> | undefined
  /** The words that do something when they are sent: they shine (see `Shine`). With the flag `g`, and always the same. */
  shining?: RegExp | undefined
  /** Names in the words that are drawn with an icon (see `Mention`). The same ones for the same words. */
  marks?: Mark[] | undefined
  /** Whether the person types on a keyboard on the screen, asked at each key. Default: never. */
  typesOnScreen?: (() => boolean) | undefined
  className?: string | undefined
}

/**
 * The composer: one capsule, a round + on the left, the words, a round send on the right. When
 * the words no longer fit on one line they take the first row and the buttons drop to a second,
 * keeping the corner of the pill: 22px, on a small screen 26px, where all of it is larger. Which shape it takes is up to useComposerStacked; the move between
 * them is Motion's layout animation, 260ms, the form's height and every part together. With a line
 * more or less its upper edge glides, and the words and the chat above with it (grow.ts).
 * Enter sends, Shift+Enter is a new line; on a keyboard on the screen Enter is a new line and the
 * button sends (enterSends).
 */
export function Composer({
  placeholder,
  suggestion,
  onSend,
  value,
  onValueChange,
  canSend,
  onStop,
  onKeyDown,
  onCaretChange,
  onPaste,
  list,
  dropping,
  add,
  end,
  sendColor,
  top,
  editorRef,
  shining,
  marks,
  typesOnScreen = () => false,
  className,
}: ComposerProps) {
  const [text, setText] = useControllableState({ prop: value, defaultProp: "", onChange: onValueChange })
  const [sent, setSent] = useState(0)
  const form = useRef<HTMLFormElement>(null)
  const own = useRef<HTMLTextAreaElement>(null)
  const line = useRef<HTMLButtonElement>(null)
  const input = editorRef ?? own
  const stacked = useComposerStacked(input, text)
  const above = useRef<HTMLDivElement>(null)
  useLowering(input, above, top)
  useShine(input, text, shining)
  const empty = !(canSend ?? text.trim())
  const offer = text === "" ? suggestion : undefined
  const fits = useOfferFits(input, offer)
  /** In the field itself. */
  const within = fits ? offer : undefined
  const take = () => {
    if (offer === undefined) return
    const field = input.current
    if (!field) return setText(offer)
    const write = () => {
      const move = line.current && takeOffer(field, line.current)
      flushSync(() => setText(offer))
      field.setSelectionRange(offer.length, offer.length)
      if (move) queueMicrotask(move) // Motion has put everything where it was by then
    }
    // A keyboard on the screen that comes up holds up the page's pictures, some 100ms on an iPhone, and the words would be
    // there before one is drawn of their way. The second is drawn after that.
    const waits = line.current && document.activeElement !== field && matchMedia("(pointer: coarse)").matches
    field.focus()
    if (waits) requestAnimationFrame(() => requestAnimationFrame(write))
    else write()
  }
  const corner = useIsMobile() ? 26 : 22 // half of one line, see styles/composer.css
  const stops = empty && onStop !== undefined

  // Only another shape is a move. iOS draws the caret where the words will be, so words that glide leave it.
  // With nothing left in it, its edge goes down at the pace of what was sent, which comes out from behind it.
  const morph = {
    layoutDependency: `${stacked} ${Boolean(top)}`,
    transition: text === "" && !top ? transitions.settle : transitions.morph,
  }

  const send = () => {
    if (empty) return
    if (onSend?.(text.trim()) === false) return
    setText("")
    setSent((n) => n + 1)
    // The next words come here. Not where that would bring up a keyboard on the screen that was away: one that is up stays.
    if (!matchMedia("(pointer: coarse)").matches) input.current?.focus()
  }

  return (
    // data-keyboard-field: all of it is kept above the keyboard, the send button too, and this box does not move with the form.
    <div data-slot="composer-frame" data-keyboard-field="" className={cn("relative", className)}>
      {/* What would be cut off there floats over the composer, and must not look like something that was sent. */}
      {offer !== undefined && !fits && (
        <button
          ref={line}
          type="button"
          data-slot="composer-offer"
          data-composer-offer=""
          data-keyboard-keep=""
          aria-label={`Write “${offer}”`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={take}
        >
          <span>{offer}</span>
          <b>
            <span className="pointer-coarse:hidden">Tab</span>
            <span className="hidden pointer-coarse:inline">Use</span>
          </b>
        </button>
      )}
      <motion.form
        ref={form}
        layout
        {...morph}
        // Motion keeps the corner round while it scales the form: give it the radius itself.
        style={{ borderRadius: corner }}
        data-slot="composer"
        data-stacked={stacked || undefined}
        data-dropping={dropping || undefined}
        className="relative flex flex-col justify-end p-(--composer-edge)"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        {/* It keeps its shape while the form is scaled. */}
        <motion.div ref={above} layout="position" {...morph}>
          {top}
        </motion.div>
        <div
          data-slot="composer-row"
          className={cn(
            "relative grid items-end gap-x-1.5 gap-y-1",
            add ? "grid-cols-[var(--composer-control)_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto] pl-2",
          )}
        >
          {add && (
            <motion.div
              layout="position"
              {...morph}
              className={cn("relative z-1", stacked && "col-start-1 row-start-2")}
            >
              {add(
                <button type="button" data-slot="composer-add" aria-label="Add">
                  <PlusIcon className="size-5 max-md:size-5.5" strokeWidth={2.4} />
                </button>,
              )}
            </motion.div>
          )}
          <motion.div
            data-slot="composer-field"
            layout="position"
            {...morph}
            // Stacked, the words have all of the capsule and scroll to its edges, under the buttons as well: their
            // room is the field's own padding (styles/composer.css).
            className={cn(
              "relative isolate min-w-0",
              stacked && "col-span-full row-span-2 row-start-1 -m-(--composer-edge)",
              stacked && !add && "-ml-[calc(var(--composer-edge)+8px)]",
            )}
          >
            <textarea
              ref={input}
              data-slot="composer-editor"
              data-marked={marks?.length ? "" : undefined}
              rows={1}
              enterKeyHint="enter"
              value={text}
              aria-label="Message"
              // The focus stays here, so this is how a screen reader hears what the arrows choose.
              {...(list && {
                "aria-autocomplete": "list",
                "aria-haspopup": "listbox",
                "aria-controls": list.id,
                "aria-activedescendant": list.option,
              })}
              placeholder={within ?? placeholder}
              data-offers={within === undefined ? undefined : ""}
              onChange={(e) => {
                setText(e.target.value)
                onCaretChange?.(e.target)
              }}
              onSelect={(e) => onCaretChange?.(e.currentTarget)}
              // React says nothing where the caret lands as the last time, also when it was moved from there since.
              onClick={(e) => onCaretChange?.(e.currentTarget)}
              onKeyUp={(e) => onCaretChange?.(e.currentTarget)}
              onPaste={onPaste}
              onKeyDown={(e) => {
                onKeyDown?.(e)
                if (offer !== undefined && e.key === "Tab" && !e.shiftKey && !e.defaultPrevented) {
                  e.preventDefault()
                  return take()
                }
                if (e.defaultPrevented || !enterSends(e.nativeEvent, typesOnScreen())) return
                e.preventDefault()
                send()
              }}
              className={cn(
                "block min-h-(--composer-control) w-full resize-none overflow-y-auto border-0 bg-transparent py-1.5 outline-none",
                stacked && (top ? "rounded-b-[22px] max-md:rounded-b-[26px]" : "rounded-2xl"),
              )}
            />
            {/* Behind the field, which has to be there when they are first drawn. */}
            {marks && marks.length > 0 && <Marks editor={input} text={text} marks={marks} />}
            {within !== undefined && (
              <button
                type="button"
                data-slot="composer-take"
                data-keyboard-keep=""
                aria-label={`Write “${within}”`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={take}
              >
                <span className="pointer-coarse:hidden">Tab</span>
                <span className="hidden pointer-coarse:inline">Use</span>
              </button>
            )}
          </motion.div>
          <motion.div
            layout="position"
            {...morph}
            className={cn(
              "relative z-1 flex min-w-0 items-center gap-1",
              add ? "col-start-3" : "col-start-2",
              stacked && "row-start-2",
            )}
          >
            {end}
            {/* The words keep the focus, or iOS puts the keyboard away (the attribute is @veynode/keyboard's). Not on the
                button: once the words are sent it is disabled, and a disabled button hears nothing. */}
            <div onMouseDown={(e) => e.preventDefault()} data-keyboard-keep="">
              <button
                type={stops ? "button" : "submit"}
                data-slot="composer-send"
                data-stops={stops || undefined}
                aria-label={stops ? "Stop" : "Send"}
                disabled={empty && !stops}
                onClick={stops ? onStop : undefined}
                style={sendColor ? { background: empty ? undefined : sendColor } : undefined}
              >
                {/* Both are always there, so that one can turn into the other. */}
                <span data-icon="send">
                  <ArrowUpIcon
                    key={sent}
                    data-sent={sent > 0 || undefined}
                    className="size-5 max-md:size-5.5"
                    strokeWidth={2.4}
                  />
                </span>
                <span data-icon="stop">
                  <SquareIcon className="size-3.5" fill="currentColor" />
                </span>
              </button>
            </div>
          </motion.div>
        </div>
      </motion.form>
    </div>
  )
}
