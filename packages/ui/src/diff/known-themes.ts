import type { ThemeRegistration } from "shiki/core"

import { type CodeTheme, codeTheme } from "./code-theme"

/** Themes many people know. Each loads once it is chosen. */
const LOADERS: Record<string, () => Promise<{ default: ThemeRegistration }>> = {
  "Catppuccin Latte": () => import("shiki/themes/catppuccin-latte.mjs"),
  "Catppuccin Mocha": () => import("shiki/themes/catppuccin-mocha.mjs"),
  Dracula: () => import("shiki/themes/dracula.mjs"),
  "GitHub Dark": () => import("shiki/themes/github-dark-default.mjs"),
  "GitHub Light": () => import("shiki/themes/github-light.mjs"),
  "Gruvbox Dark": () => import("shiki/themes/gruvbox-dark-medium.mjs"),
  "Gruvbox Light": () => import("shiki/themes/gruvbox-light-medium.mjs"),
  Monokai: () => import("shiki/themes/monokai.mjs"),
  "Night Owl": () => import("shiki/themes/night-owl.mjs"),
  Nord: () => import("shiki/themes/nord.mjs"),
  "One Dark Pro": () => import("shiki/themes/one-dark-pro.mjs"),
  "One Light": () => import("shiki/themes/one-light.mjs"),
  "Rosé Pine": () => import("shiki/themes/rose-pine.mjs"),
  "Solarized Dark": () => import("shiki/themes/solarized-dark.mjs"),
  "Solarized Light": () => import("shiki/themes/solarized-light.mjs"),
  "Tokyo Night": () => import("shiki/themes/tokyo-night.mjs"),
  "VS Code Dark": () => import("shiki/themes/dark-plus.mjs"),
  "VS Code Light": () => import("shiki/themes/light-plus.mjs"),
}

export const KNOWN_THEMES: readonly string[] = Object.keys(LOADERS)

/** One of `KNOWN_THEMES`. */
export async function knownTheme(name: string): Promise<CodeTheme> {
  const { type, colors, tokenColors, settings } = (await LOADERS[name]!()).default
  // Without what shiki has beside it, and as it can go to a worker.
  return codeTheme(`known:${name}`, { type, colors, tokenColors: tokenColors ?? settings })
}
