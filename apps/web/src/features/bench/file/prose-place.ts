import { type RefObject, useLayoutEffect } from "react"

/** Where each text was left, for as long as this page is there: at which of its parts, and how far that is from the top. */
const left = new Map<string, { part: number; top: number }>()

const PARTS = ":is(h1, h2, h3, h4, h5, h6, p, li, pre, tr)"

/** A text drawn as what it means opens again where it was left, also in a layout of another width. */
export function useProsePlace(id: string, areaRef: RefObject<HTMLElement | null>, isShown: boolean) {
  useLayoutEffect(() => {
    const view = areaRef.current
    if (!view || !isShown) return
    const topOf = (part: Element) => part.getBoundingClientRect().top - view.getBoundingClientRect().top
    const before = left.get(id)
    const at = before && view.querySelectorAll(PARTS)[before.part]
    // The area may have been scrolled by what was in it before.
    if (at) view.scrollTop += topOf(at) - before.top
    else view.scrollTop = 0
    const note = () => {
      // Hidden, all of them are at the top.
      if (view.clientHeight === 0) return
      const parts = [...view.querySelectorAll(PARTS)]
      const part = parts.findIndex((one) => one.getBoundingClientRect().bottom > view.getBoundingClientRect().top)
      if (view.scrollTop <= 0 || part < 0) left.delete(id)
      else left.set(id, { part, top: topOf(parts[part]!) })
    }
    // A glide may still go on as it leaves, when its parts are gone already.
    let next = 0
    const noteSoon = () => {
      next ||= requestAnimationFrame(() => {
        next = 0
        note()
      })
    }
    view.addEventListener("scroll", noteSoon)
    return () => {
      view.removeEventListener("scroll", noteSoon)
      cancelAnimationFrame(next)
      // What comes in its stead in the same area begins at its top, unless it has a place of its own.
      view.scrollTop = 0
    }
  }, [id, areaRef, isShown])
}
