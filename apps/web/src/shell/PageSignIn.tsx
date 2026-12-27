import { useMutation, useQuery } from "@tanstack/react-query"
import type { Results } from "@veynode/protocol"
import { Button, Spinner, toast } from "@veynode/ui"
import { atom, useAtom } from "jotai"
import { type ReactNode, useEffect } from "react"

import { node } from "../data/node"
import { DeviceWord } from "./DeviceWord"
import { Heading } from "./Heading"

const LOOK_MS = 2000
/** The page in the browser names this button. */
export const ADD_HERE = "Add this computer"

/** The page that the person is on in their browser. It is still known when they have closed the dialog meanwhile. */
export const askedPage = atom<Results["account/ask_page"] & { gateway?: string }>()

const openPage = (page: string) => void window.open(page, "_blank", "noopener,noreferrer")

/** Leads to a page of the gateway, where there are more ways to sign in than here. */
export function useAskPage() {
  const [, setAsked] = useAtom(askedPage)
  return useMutation({
    /** It throws when what was typed is no address. */
    mutationFn: async (read: () => Promise<{ gateway?: string }>) => {
      // A browser lets a page open a tab right after a press, and not once the service has answered.
      const tab = window.open("", "_blank")
      if (tab) tab.opener = null
      try {
        const at = await read()
        const asked = await node.request("account/ask_page", at)
        if (tab) tab.location.replace(asked.page)
        // The window of `vn desktop` has no tabs, and gives an address to the browser.
        else openPage(asked.page)
        setAsked({ ...asked, ...at })
      } catch (error) {
        tab?.close()
        throw error
      }
    },
  })
}

type PageSignInProps = { onDone: () => void; back: ReactNode }

/** Waits for the person to let this computer in there, and asks them here once more: see `askOnPage` of `packages/link`. */
export function PageSignIn({ onDone, back }: PageSignInProps) {
  const [asked, setAsked] = useAtom(askedPage)
  const { data: answer, error } = useQuery({
    queryKey: ["account-page", asked?.key],
    queryFn: () => node.request("account/page_answer", { key: asked!.key }),
    enabled: asked !== undefined,
    refetchInterval: ({ state }) => (state.data || state.error ? false : LOOK_MS),
    // They are in another window all the while.
    refetchIntervalInBackground: true,
    retry: false,
    gcTime: 0,
  })
  useEffect(() => {
    if (!error) return
    toast.error(error.message)
    setAsked(undefined)
  }, [error, setAsked])
  const joining = useMutation({
    mutationFn: async (code: string) => {
      await node.request("account/join", { code, ...(asked?.gateway && { gateway: asked.gateway }) })
    },
    onSuccess: () => {
      setAsked(undefined)
      onDone()
    },
  })
  if (!asked) return null
  if (answer)
    return (
      <>
        <Heading title={`Sign in as ${answer.email}?`}>This computer joins that account. The chats here stay.</Heading>
        <Button size="lg" busy={joining.isPending} onClick={() => joining.mutate(answer.code)}>
          {ADD_HERE}
        </Button>
        {back}
      </>
    )
  return (
    <>
      <Heading title="Go on in your browser">
        Sign in there or create an account. Then add this computer, if the page shows this code:
      </Heading>
      <DeviceWord>{asked.word}</DeviceWord>
      <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        Waiting for your browser
      </p>
      <Button size="lg" variant="outline" onClick={() => openPage(asked.page)}>
        Open the page again
      </Button>
      {back}
    </>
  )
}
