import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query"
import { DEFAULT_EDITOR_THEME, EDITORS_SINCE, TERMINAL_THEMES } from "@veynode/protocol"
import { type CodeTheme, codeTheme } from "@veynode/ui"
import { KNOWN_THEMES, knownTheme } from "@veynode/ui/code-themes"

import { node, useNode } from "../data/node"

/** The person's own themes, on the computer that has their settings. */
export const ownThemesQuery = queryOptions({
  queryKey: ["editor-themes"],
  queryFn: () => node.request("editor/themes", {}),
  staleTime: 60_000,
  // They come back from the editor in which they wrote one.
  refetchOnWindowFocus: "always",
})

const themeQuery = (name: string, changed: number | undefined) =>
  queryOptions({
    queryKey: ["editor-theme", name, changed ?? null],
    queryFn: async (): Promise<CodeTheme> =>
      changed === undefined
        ? knownTheme(name)
        : codeTheme(`own:${name}:${changed}`, await node.request("editor/theme", { name })),
    staleTime: Infinity,
  })

/** `theme`: undefined for a usual one. */
type Chosen = { theme: CodeTheme | undefined; isComing: boolean; problem: string | undefined }

/** The theme for files that is chosen. */
export const useEditorTheme = () => useTheme(useNode().config.editor.theme, [DEFAULT_EDITOR_THEME])
/** That for terminals, which is one of their own or one for files. */
export const useTerminalTheme = () => useTheme(useNode().config.terminal.theme, TERMINAL_THEMES)

/** A file of the person's own goes before a known one with that name. */
function useTheme(name: string, usual: readonly string[]): Chosen {
  const { status, protocol } = useNode()
  const isUsual = usual.includes(name)
  const isKnown = KNOWN_THEMES.includes(name)
  const canAsk = !isUsual && status === "online" && protocol >= EDITORS_SINCE
  const own = useQuery({ ...ownThemesQuery, enabled: canAsk })
  const file = own.data?.themes.find((one) => one.name === name)
  // Without an answer about the person's own it is the known one, if it is one.
  const isReady = own.data !== undefined || !own.isFetching
  const canUse = !isUsual && (file ? file.problem === undefined : isKnown || !isReady)
  const found = useQuery({
    ...themeQuery(name, file?.changed),
    enabled: canUse && isReady,
    // It stays as it was until the next one is there, also while somebody writes in theirs.
    placeholderData: keepPreviousData,
  })
  const theme = canUse ? found.data : undefined
  if (isUsual) return { theme: undefined, isComing: false, problem: undefined }
  const problem =
    file?.problem ?? found.error?.message ?? (own.data && !file && !isKnown ? "It is not there" : undefined)
  return { theme, isComing: canUse && !theme && (own.isLoading || found.isLoading), problem }
}
