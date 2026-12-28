import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { Results } from "@veynode/protocol"
import { Button, Spinner, toast } from "@veynode/ui"
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai"
import { type ReactNode, useEffect } from "react"

import { node } from "../data/node"
import { windowBridge } from "../data/web"
import { accountQuery } from "./account"
import { DeviceWord } from "./DeviceWord"
import { Heading } from "./Heading"

const LOOK_MS = 2000
/** The page in the browser names this button. */
export const ADD_HERE = "Add this computer"

type Asked = Results["account/ask_page"] & { gateway?: string; answer?: { code: string; email: string } }

/** The page that the person is on in their browser, and then its answer. It is still known when they close the dialog. */
export const askedPage = atom<Asked>()
/** Where they would see the answer. */
const isShownAtom = atom(false)

const openPage = (page: string) => void window.open(page, "_blank", "noopener,noreferrer")

/** Leads to a page of the gateway, where there are more ways to sign in than here. */
export function useAskPage() {
  const setAsked = useSetAtom(askedPage)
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

/** Signs in with the answer. A code is good once and not for long: when it fails, the person begins again. */
function useJoin(onDone?: () => void) {
  const setAsked = useSetAtom(askedPage)
  const queries = useQueryClient()
  return useMutation({
    mutationFn: async ({ answer, gateway }: Asked) => {
      try {
        await node.request("account/join", { code: answer!.code, ...(gateway && { gateway }) })
      } catch (cause) {
        setAsked(undefined)
        throw new Error("This computer was not added. It took too long, or the gateway did not answer: begin again", {
          cause,
        })
      }
    },
    onSuccess: async () => {
      await queries.invalidateQueries(accountQuery)
      setAsked(undefined)
      onDone?.()
    },
  })
}

/** Waits for the answer, wherever in the app the person is, and shows them the app again once it is there. */
export function PageAnswer() {
  const [asked, setAsked] = useAtom(askedPage)
  const isShown = useAtomValue(isShownAtom)
  const { mutate: join } = useJoin()
  const key = asked?.key
  const { data: answer, error } = useQuery({
    queryKey: ["account-page", key],
    queryFn: () => node.request("account/page_answer", { key: key! }),
    enabled: key !== undefined && !asked?.answer,
    refetchInterval: ({ state }) => (state.data ? false : LOOK_MS),
    // They are in another window all the while.
    refetchIntervalInBackground: true,
    // The network may be away for a moment.
    retry: 2,
    gcTime: 0,
  })
  useEffect(() => {
    if (!error) return
    // Who has closed the dialog and not answered has given it up.
    if (isShown) toast.error(error.message)
    setAsked(undefined)
  }, [error, isShown, setAsked])
  useEffect(() => {
    if (!answer || !asked || asked.answer) return
    const answered = { ...asked, answer }
    setAsked(answered)
    // Where it may not come to the front, its icon blinks.
    if (windowBridge()) void node.request("window/open", {}).catch(console.error)
    if (!isShown)
      toast.offer("Finish signing in", ADD_HERE, () => join(answered), {
        sticker: "laptop",
        detail: `As ${answer.email}`,
      })
  }, [answer, asked, isShown, setAsked, join])
  return null
}

type PageSignInProps = { onDone: () => void; back: ReactNode }

/** Waits for the person to let this computer in there, and asks them here once more: see `askOnPage` of `packages/link`. */
export function PageSignIn({ onDone, back }: PageSignInProps) {
  const asked = useAtomValue(askedPage)
  const setShown = useSetAtom(isShownAtom)
  useEffect(() => {
    setShown(true)
    return () => setShown(false)
  }, [setShown])
  const joining = useJoin(onDone)
  if (!asked) return null
  if (asked.answer)
    return (
      <>
        <Heading title={`Sign in as ${asked.answer.email}?`}>
          This computer joins that account. The chats here stay.
        </Heading>
        <Button size="lg" busy={joining.isPending} onClick={() => joining.mutate(asked)}>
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
