import {
  codeToTokensWithThemes,
  createShikiPrimitiveAsync,
  getLastGrammarState,
  type GrammarState,
  type LanguageRegistration,
  type ThemeRegistrationRaw,
} from "shiki/core"
import { createJavaScriptRegexEngine, defaultJavaScriptRegexConstructor } from "shiki/engine/javascript"
import dark from "shiki/themes/github-dark-default.mjs"
import light from "shiki/themes/github-light.mjs"

/** Both in one, so what is drawn follows the page by itself. */
const USUAL = { light: "github-light", dark: "github-dark-default" }

export type Highlighter = Awaited<ReturnType<typeof start>>

/**
 * Safari takes 5 ms for each regex with flag `v` and a class like `[$_\p{L}\p{M}\p{N}]`, and a language has hundreds.
 * ES2018 has flag `u` instead: the first TypeScript is there in 0.3 s and not in 1.8. Only `\p{print}`, in YAML, cannot
 * be said with it.
 */
const engine = createJavaScriptRegexEngine({
  regexConstructor: (pattern) =>
    defaultJavaScriptRegexConstructor(pattern, { target: pattern.includes("\\p{print}") ? "auto" : "ES2018" }),
})

/**
 * A line that takes longer gets one colour from there on, and the lines after it wrong ones. After shiki's own 500 ms
 * that is the first line of C++ on a slow phone; without a limit a minified file keeps it busy for minutes.
 */
const LINE_MS = 2000

/** Of shiki only what makes tokens: `createHighlighterCore` brings what writes HTML with it. */
export async function start() {
  const shiki = await createShikiPrimitiveAsync({ themes: [light, dark], langs: [], engine })
  return {
    /** Whether what comes next is coloured the same after both. */
    isSame: (one: GrammarState, other: GrammarState) =>
      one.themes.every((theme) => one.getInternalStack(theme)!.equals(other.getInternalStack(theme)!)),
    load: (...languages: LanguageRegistration[]) => shiki.loadLanguage(...languages),
    /** Has it by this name from now on. */
    loadTheme: async (name: string, source: object) => {
      if (!shiki.getLoadedThemes().includes(name)) await shiki.loadTheme({ ...(source as ThemeRegistrationRaw), name })
    },
    /** `theme`: one that is loaded. Without it, it is the usual ones. `after`: how the grammar stood where this text begins, which is `state` of what is before it. */
    tokens: (text: string, lang: string, after?: GrammarState, theme?: string) => {
      const lines = codeToTokensWithThemes(shiki, text, {
        lang,
        themes: theme === undefined ? USUAL : { light: theme },
        tokenizeTimeLimit: LINE_MS,
        ...(after && { grammarState: after }),
      })
      // It is only missing for lines that have not just been made here.
      return { lines, state: getLastGrammarState(shiki, lines)! }
    },
  }
}
