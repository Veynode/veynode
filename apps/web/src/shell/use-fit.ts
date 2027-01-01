import { hasScreenKeys, writesIn } from "@veynode/keyboard"
import { onAndroid } from "@veynode/keyboard/window"
import { useMode, useStackState } from "@veynode/navigation/react"
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react"

import { NEW_CHAT, unsent } from "../data/unsent"
import {
  COMPUTER_SETTINGS,
  computerOfParam,
  computerParam,
  HOME,
  isSettingsPart,
  pagesInSettings,
  settingsPages,
  useAppNavigator,
} from "../navigation"
import { hasMouse, keysCome } from "./keys-free"

type Movable = keyof typeof pagesInSettings
const movable = Object.keys(pagesInSettings) as Movable[]

/** The name that a page of `pagesInSettings` has on this screen. */
export function usePageHere() {
  const phone = useMode() === "stack"
  return <P extends Movable>(page: P): P | (typeof pagesInSettings)[P] => (phone ? pagesInSettings[page] : page)
}

type Field = HTMLInputElement | HTMLTextAreaElement
const isField = (at: Element | null): at is Field => at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement
const isInPane = (at: Element) => at.closest("[data-pane]") !== null
/** What lies over the pages stays as the layout changes. */
const OVER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

/** What the person writes in: another layout has it anew. */
type Writing = {
  label: string | null
  text: string
  inPane: boolean
  /** Of several with that name and these words. */
  nth: number
  caret: [start: number, end: number] | undefined
}

const labelOf = (at: Field) => at.ariaLabel ?? at.labels?.[0]?.textContent ?? null
const fieldsAs = ({ label, text }: Pick<Writing, "label" | "text">) =>
  [...document.querySelectorAll<Field>("input, textarea")].filter((at) => labelOf(at) === label && at.value === text)
/** What of the page itself one writes in besides its composer. */
const OF_PAGE = '[data-slot="find-bar"], [data-slot="question"], form[data-slot="takeover"]'

/**
 * The field that lost the keys since the window became too narrow for the page and its bench, which hides the page
 * (Sheet.tsx): Chrome may take them before this layout is drawn.
 */
let hidden: Field | undefined
function useNotesHidden() {
  useEffect(() => {
    const noteOut = ({ target }: FocusEvent) => {
      const at = target as Element
      if (isField(at) && at.isConnected && !at.checkVisibility()) hidden = at
    }
    const forget = () => void (hidden = undefined)
    document.addEventListener("focusout", noteOut)
    for (const type of ["focusin", "pointerdown", "keydown"]) document.addEventListener(type, forget, true)
    return () => {
      document.removeEventListener("focusout", noteOut)
      for (const type of ["focusin", "pointerdown", "keydown"]) document.removeEventListener(type, forget, true)
    }
  }, [])
}

/**
 * As the layout becomes this one: whether they write in the page beside the bench, in its composer or in what looks for
 * words there, and what they go on in if they have a real keyboard. With one on the screen the field is left. Android
 * does not say whether there is a real one or theirs was put away, but with a mouse there is one as a rule.
 * `_wide` is for the compiler, which would keep the first answer.
 */
const writingAs = (_wide: boolean) => {
  const field = hidden ?? writesIn()
  const isOfPage = field instanceof HTMLTextAreaElement || field?.closest(OF_PAGE)
  const inPage = field !== null && Boolean(isOfPage) && field.closest("[data-sheet]") !== null && !isInPane(field)
  const at = hidden ?? document.activeElement
  const goesOn = isField(at) && at.closest(OVER) === null && !hasScreenKeys() && (!onAndroid(navigator) || hasMouse())
  const writing: Writing | undefined = goesOn
    ? {
        label: labelOf(at),
        text: at.value,
        inPane: isInPane(at),
        nth: fieldsAs({ label: labelOf(at), text: at.value })
          .filter((one) => isInPane(one) === isInPane(at))
          .indexOf(at),
        caret: at.selectionStart === null ? undefined : [at.selectionStart, at.selectionEnd ?? at.selectionStart],
      }
    : undefined
  return { inPage, writing }
}

/** So long after an iPad was turned, `@veynode/keyboard` is done with what iOS makes of that. */
const TURNED_MS = 1000

/** The same field as it is in this layout. Of two composers with the same words, the one that is where theirs was. */
const fieldOf = (writing: Writing) => {
  const same = fieldsAs(writing)
  const beside = same.filter((at) => isInPane(at) === writing.inPane)
  const isSeen = (at: Field | undefined) => at?.closest("[inert]") === null && at.checkVisibility()
  return [beside[writing.nth], ...beside, ...same].find(isSeen)
}

/** What the person wrote in gets the keys again, unless they have pressed something meanwhile. */
function useGoesOn(writing: Writing | undefined, onDone: () => void) {
  const done = useEffectEvent(onDone)
  // Before anything in the new layout takes the keys for itself.
  useLayoutEffect(() => {
    if (!writing) return
    keysCome(true)
    const end = () => done()
    const timer = setTimeout(() => {
      const field = document.activeElement?.closest(OVER) ? undefined : fieldOf(writing)
      const { caret } = writing
      const point = () => caret && document.activeElement === field && field?.setSelectionRange(...caret)
      field?.focus({ preventScroll: true })
      point()
      // An address is selected as it gets the focus, a frame later.
      requestAnimationFrame(point)
      done()
    }, TURNED_MS)
    // To another place.
    const onKey = (e: KeyboardEvent) => e.key === "Tab" && end()
    window.addEventListener("pointerdown", end, true)
    window.addEventListener("keydown", onKey, true)
    return () => {
      keysCome(false)
      clearTimeout(timer)
      window.removeEventListener("keydown", onKey, true)
      window.removeEventListener("pointerdown", end, true)
    }
  }, [writing])
}

/**
 * Three things are elsewhere on a wide screen than on a phone: beside the list there is always a page, which shows what
 * a phone has in the list, Settings is a dialog over the page, not pages of its own, and the pages of
 * `pagesInSettings` are not in it. An address made for the other one, by a link or by a window that was made wider or
 * narrower, is changed for its own here.
 */
export function useFit() {
  const navigator = useAppNavigator()
  const wide = useMode() === "split"
  const { stack, overlays, notFound, search } = useStackState()
  const page = notFound ? undefined : stack.at(-1)
  // None of these under a dialog: what is typed in that would be lost.
  const nothingOpen = wide && page?.route.slot === "list" && overlays.length === 0
  const computer = page?.name === COMPUTER_SETTINGS ? page.params.computerId : undefined
  const settings =
    page?.name === "/settings" ||
    computer !== undefined ||
    Object.values<string | undefined>(settingsPages).includes(page?.name)
  const asDialog = wide && settings && overlays.length === 0
  const asPage = !wide && overlays.length === 1 && overlays[0]?.id === "settings"
  const part = asDialog
    ? computer !== undefined
      ? computerParam(computer)
      : Object.keys(settingsPages).find((name) => isSettingsPart(name) && settingsPages[name] === page?.name)
    : overlays[0]?.param
  const pageHere = usePageHere()
  const own = movable.find((name) => name === page?.name || pagesInSettings[name] === page?.name)
  const movedTo =
    page && own && overlays.length === 0 && pageHere(own) !== page.name
      ? navigator.href(pageHere(own), page.params as { taskId: string })
      : undefined
  const [wasWide, setWasWide] = useState(wide)
  /** The bench that covers what they were writing in, since the window is narrow. */
  const [covers, setCovers] = useState<string>()
  /** They go on in it. */
  const [writing, setWriting] = useState<Writing>()
  /** It was only there beside the list, which a narrow window has on a page of its own. */
  const [wasBeside, setWasBeside] = useState<string>()
  if (wide !== wasWide) {
    setWasWide(wide)
    // Read while rendering: later the page is another one already.
    const now = writingAs(wide)
    setCovers(!wide && page?.route.slot === "bench" && now.inPage ? page.path : undefined)
    const { text, attached, starting } = unsent.of(NEW_CHAT)
    const isIdle = search === "" && !now.writing && text === "" && attached.length === 0 && !starting
    setWasBeside(!wide && page?.name === HOME && isIdle ? page.key : undefined)
    // Changed twice in a moment, nothing has the keys yet.
    setWriting(now.writing ?? (writing && { ...writing }))
  }
  // A small iPad that is turned upright, or a window made narrower: the bench would cover what they write in.
  const leavesBench = covers !== undefined && covers === page?.path && overlays.length === 0 ? stack.at(-2) : undefined
  const toList = wasBeside !== undefined && wasBeside === page?.key && overlays.length === 0
  useNotesHidden()
  useGoesOn(writing, () => setWriting(undefined))
  /** The bench that was left so, and beside what it is to be again. */
  const bench = useRef<{ beside: string; path: string }>(undefined)
  /** What was behind Settings when a narrower window made a page of it. */
  const behind = useRef<string>(undefined)
  useLayoutEffect(() => {
    if (!settings && !asPage) behind.current = undefined
    const before = asDialog ? behind.current : undefined
    if (before !== undefined) navigator.navigate(before, { replace: true, animate: false })
    else if (nothingOpen || asDialog) navigator.to(HOME, {}, { replace: true })
    if (asDialog) navigator.openOverlay("settings", { param: part, replace: true })
    if (leavesBench && page) {
      setCovers(undefined)
      bench.current = { beside: leavesBench.path, path: page.path }
      navigator.navigate(leavesBench.path, { replace: true, animate: false })
    } else if (bench.current && page?.path !== bench.current.beside) bench.current = undefined
    else if (bench.current && wide) {
      navigator.navigate(bench.current.path, { replace: true, animate: false })
      bench.current = undefined
    }
    if (asPage) {
      behind.current = page?.path
      const computerId = computerOfParam(part)
      if (computerId !== undefined) navigator.to(COMPUTER_SETTINGS, { computerId }, { replace: true })
      else navigator.to(isSettingsPart(part) ? settingsPages[part] : "/settings", {}, { replace: true })
    }
    if (movedTo) navigator.navigate(movedTo, { replace: true, animate: false })
    if (toList) navigator.to("/", {}, { replace: true })
  }, [navigator, nothingOpen, asDialog, asPage, part, movedTo, toList, settings, page, wide, leavesBench])
}
