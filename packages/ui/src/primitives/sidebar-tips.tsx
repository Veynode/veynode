"use client"

import { useEffect, useState } from "react"

import { Tooltip, TooltipContent } from "./tooltip"

/** So long the pointer rests on an icon first. */
const REST_MS = 600

/**
 * Says what the icon under the pointer is called, or the one that the keyboard is at, while a sidebar is folded to its
 * icons (`tooltip` of `SidebarMenuButton`). One for all rows, drawn only then: so an app can load it later, and no row
 * is made anew for it.
 */
export function SidebarTips() {
  const [row, setRow] = useState<HTMLElement>()
  // Apart from the row, whose name is still there while it goes.
  const [isOpen, setOpen] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let under: HTMLElement | null = null
    const rowOf = ({ target }: Event) =>
      target instanceof Element ? target.closest<HTMLElement>("[data-tooltip]") : null
    const show = (one: HTMLElement) => {
      setRow(one)
      setOpen(true)
    }
    const hide = () => {
      clearTimeout(timer)
      setOpen(false)
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return
      const now = rowOf(event)
      if (now === under) return
      under = now
      hide()
      if (now) timer = setTimeout(() => show(now), REST_MS)
    }
    const focus = (event: FocusEvent) => {
      const now = rowOf(event)
      if (now?.matches(":focus-visible")) show(now)
    }
    document.addEventListener("pointerover", move)
    document.addEventListener("pointerdown", hide)
    document.addEventListener("focusin", focus)
    document.addEventListener("focusout", hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("pointerover", move)
      document.removeEventListener("pointerdown", hide)
      document.removeEventListener("focusin", focus)
      document.removeEventListener("focusout", hide)
    }
  }, [])
  return (
    <Tooltip open={isOpen} onOpenChange={(to) => !to && setOpen(false)}>
      <TooltipContent anchor={row} side="right">
        {row?.dataset.tooltip}
      </TooltipContent>
    </Tooltip>
  )
}
