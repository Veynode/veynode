import { ACCENTS, type Appearance, THEMES } from "@veynode/protocol"
import { useMediaQuery } from "@veynode/ui"
import { getDefaultStore, useAtomValue } from "jotai"

import { BASE } from "../data/hosted"
import { windowBridge } from "../data/web"
import { oneOf, orElse, savedAtom, savedKey } from "./use-saved"

export type Theme = (typeof THEMES)[number]
export const themeAtom = savedAtom<Theme>("theme", oneOf(THEMES), true)

/** Their colours are in theme.css of @veynode/ui. */
export const accents = ACCENTS
export type Accent = (typeof accents)[number]
export const accentAtom = savedAtom<Accent>("accent", oneOf(accents), true)

/** The greys, and the themes of palettes.css in @veynode/ui. Each goes with light as with dark. */
export const palettes = ["grey", "fjord", "pine", "plum"] as const
export type Palette = (typeof palettes)[number]
export const paletteAtom = savedAtom<Palette>("palette", oneOf(palettes), true)

/** Whether paper lies around the page of a wide screen. Without it only a line parts it from the sidebar (app.css). */
export const pageSpaceAtom = savedAtom("page-space", orElse<boolean>(true), true)

/** `--paper-color` in paper.css of @veynode/ui, for what the system draws around the page of an installed app. */
export const PAPERS: Record<Palette, { light: string; dark: string }> = {
  grey: { light: "#f2f2f3", dark: "#0c0c0e" },
  fjord: { light: "#e6edf3", dark: "#0b1118" },
  pine: { light: "#e5eee8", dark: "#09110d" },
  plum: { light: "#efe8ef", dark: "#120c14" },
}

/** What an agent chose for the person. Its computer may know others than this page. */
export function setAppearance({ theme, color }: Appearance): void {
  const store = getDefaultStore()
  if (theme && THEMES.includes(theme)) store.set(themeAtom, theme)
  if (color && accents.includes(color)) store.set(accentAtom, color)
}

/**
 * One for each theme, with its paper: Android starts an installed app on that, and has it under the page, where its
 * buttons are, whatever the page says later. It looks now and then whether the colour is another one.
 */
const MANIFEST = { light: `${BASE}manifest.webmanifest`, dark: `${BASE}manifest-dark.webmanifest` }

const SYSTEM_DARK = "(prefers-color-scheme: dark)"

/** Whether the page is dark now. */
export function useIsDark(): boolean {
  const chosen = useAtomValue(themeAtom)
  const system = useMediaQuery(SYSTEM_DARK)
  return chosen === "dark" || (chosen === "system" && system)
}

/** Runs in the head, before anything is drawn: the page as it was chosen, which `followTheme` keeps from then on. */
export const readTheme = `{const root=document.documentElement
const saved=(key)=>{try{return JSON.parse(localStorage.getItem(key))}catch{}}
const theme=saved("${savedKey("theme")}"),accent=saved("${savedKey("accent")}")
const papers=${JSON.stringify(PAPERS)},chosen=saved("${savedKey("palette")}")
const palette=Object.hasOwn(papers,chosen)?chosen:"grey"
if(palette!=="grey")root.dataset.palette=palette
const dark=theme==="dark"||theme!=="light"&&matchMedia("${SYSTEM_DARK}").matches
root.classList.toggle("dark",dark)
if(accent)root.dataset.accent=accent
if(saved("${savedKey("page-space")}")===false)root.dataset.flush=""
if(window.veynode?.isGlass)root.dataset.glass=""
const bar=document.createElement("meta")
bar.name="theme-color"
bar.content=papers[palette][dark?"dark":"light"]
const manifest=document.createElement("link")
manifest.rel="manifest"
manifest.href=dark?"${MANIFEST.dark}":"${MANIFEST.light}"
document.head.append(bar,manifest)}`

/** Keeps the page in what is chosen: when that changes, here or in another tab, and when the system does. */
export function followTheme(onChange: () => void): () => void {
  const system = matchMedia(SYSTEM_DARK)
  const { classList, dataset } = document.documentElement
  const store = getDefaultStore()
  const apply = () => {
    const chosen = store.get(themeAtom)
    const accent = store.get(accentAtom)
    const palette = store.get(paletteAtom)
    document.documentElement.toggleAttribute("data-flush", !store.get(pageSpaceAtom))
    windowBridge()?.setTheme(chosen)
    const dark = chosen === "dark" || (chosen === "system" && system.matches)
    if (dark === classList.contains("dark") && accent === dataset.accent && palette === (dataset.palette ?? "grey"))
      return
    classList.toggle("dark", dark)
    dataset.accent = accent
    if (palette === "grey") delete dataset.palette
    else dataset.palette = palette
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", PAPERS[palette][dark ? "dark" : "light"])
    document.querySelector("link[rel=manifest]")?.setAttribute("href", dark ? MANIFEST.dark : MANIFEST.light)
    onChange()
  }
  apply()
  const unsubscribe = [
    store.sub(themeAtom, apply),
    store.sub(accentAtom, apply),
    store.sub(paletteAtom, apply),
    store.sub(pageSpaceAtom, apply),
  ]
  system.addEventListener("change", apply)
  return () => {
    for (const stop of unsubscribe) stop()
    system.removeEventListener("change", apply)
  }
}
