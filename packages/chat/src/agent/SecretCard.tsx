import type { SecretPlace } from "@veynode/protocol"
import { Button, Input, Spinner, toast } from "@veynode/ui"
import { CheckIcon, XIcon } from "lucide-react"
import { createContext, use, useEffect, useState } from "react"

import { CardLine } from "../parts/CardLine"
import { FormHead } from "../parts/FormHead"
import type { SecretItem } from "./timeline"
import type { OnAnswer } from "./types"

/**
 * Hands a secret over for the place its question names. It is over when it is there, or when the person was told why not:
 * false.
 */
export type OnSecret = (requestId: string, secret: string) => Promise<boolean>
export const SecretContext = createContext<OnSecret | null>(null)

/** What was typed and not sent does not stay for whoever comes by later. */
const FORGET_MS = 5 * 60_000

/**
 * A password or a key for a place: what it is and why, then in one box exactly where it goes and the field for it. What
 * is left of the field afterwards is as high, and so is the last line, so the card is as high in every state.
 */
export function SecretCard({ item, onAnswer }: { item: SecretItem; onAnswer: OnAnswer }) {
  const give = use(SecretContext)
  // Nowhere else, unlike what is filled in elsewhere: neither with what a row keeps nor with what is not sent.
  const [secret, setSecret] = useState("")
  const [sending, setSending] = useState(false)
  const [isForgotten, setForgotten] = useState(false)
  const { id, answer } = item
  useEffect(() => {
    if (!secret) return
    const timer = setTimeout(() => {
      setSecret("")
      setForgotten(true)
    }, FORGET_MS)
    return () => clearTimeout(timer)
  }, [secret])
  // Also when it was answered on another device, or did not get to its place.
  if (answer !== undefined && secret) setSecret("")

  const { what, reason, place } = item.secret
  const head = <FormHead sticker="key" title={what} line={reason} />
  const where = (
    <div data-slot="secret-place">
      <Place place={place} />
    </div>
  )
  if (answer !== undefined) {
    const Mark = answer === "done" ? CheckIcon : XIcon
    const isGiven = answer === "done" || answer === "failed"
    return (
      <section data-slot="takeover" data-state="ended" aria-label={what}>
        {head}
        <div data-slot="ask-box">
          {where}
          {/* Not as long as it was: that is kept nowhere. */}
          <div data-slot="secret-given" aria-hidden>
            {isGiven ? "••••••••" : "Left empty"}
          </div>
        </div>
        <CardLine>
          <Mark aria-hidden className="size-3.5 flex-none" />
          <span className="truncate">
            {answer === "done" ? "Done" : answer === "failed" ? "It did not get there" : "Skipped"}
          </span>
        </CardLine>
      </section>
    )
  }
  return (
    <form
      data-slot="takeover"
      data-state="waiting"
      aria-label={what}
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault()
        if (!secret || !give || sending) return
        setSending(true)
        // One that did not get through, as without a connection, is still there to be sent again.
        void give(id, secret)
          .then((isThere) => isThere && setSecret(""))
          .finally(() => setSending(false))
      }}
    >
      {head}
      <div data-slot="ask-box">
        {where}
        <Input
          data-bare=""
          type="password"
          aria-label={what}
          placeholder={isForgotten ? "Cleared after 5 minutes. Type it again" : "Type or paste it"}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          data-1p-ignore=""
          data-lpignore="true"
          // Not disabled: it would lose the focus, and a phone its keyboard, also when it has to be sent again.
          readOnly={sending}
          onPaste={(event) => {
            // The field would make one line of them, and nobody would see that the key is not what it was.
            if (!/[\r\n]./.test(event.clipboardData.getData("text"))) return
            event.preventDefault()
            toast.error("Only one line can be sent from here", { detail: byHand(place) })
          }}
          value={secret}
          onChange={({ target }) => {
            setSecret(target.value)
            setForgotten(false)
          }}
        />
      </div>
      <CardLine
        ways={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={sending}
              onClick={() => onAnswer(id, { kind: "decline" })}
            >
              Skip
            </Button>
            <Button type="submit" size="sm" disabled={!secret}>
              {sending ? <Spinner /> : ways[place.kind]}
            </Button>
          </>
        }
      >
        {/* Not that the agent never sees it: it may have written what takes it there. */}
        <span className="truncate">{place.kind === "file" ? "The agent can read it" : "Not kept in the chat"}</span>
      </CardLine>
    </form>
  )
}

/** What the press does there. */
const ways = { terminal: "Enter", command: "Run", field: "Enter", file: "Save" } as const

/** How the person gets one of several lines there, such as a private key. */
function byHand(place: SecretPlace): string {
  switch (place.kind) {
    case "terminal":
      return `Paste it into ${place.title} yourself`
    case "command":
      return place.variable
        ? `Run the command in a terminal yourself, with it in ${place.variable}`
        : "Run the command in a terminal yourself, and paste it there"
    case "field":
      return `Paste it into the field in ${place.app} yourself`
    case "file":
      return `Put it into ${place.path} yourself`
  }
}

/** All of where it goes, so that an odd place is seen, in words that stay true when it is over. */
function Place({ place }: { place: SecretPlace }) {
  switch (place.kind) {
    case "terminal":
      return (
        <>
          For {place.title}
          <pre>{place.asks}</pre>
        </>
      )
    case "command":
      return (
        <>
          For{" "}
          {place.variable && (
            <>
              <code>{place.variable}</code> in{" "}
            </>
          )}
          <code>{place.command}</code>
        </>
      )
    case "field":
      return (
        <>
          For {place.field ? <code>{place.field}</code> : "a field"} in {place.app}
          {place.window && `, “${place.window}”`}
        </>
      )
    case "file":
      return (
        <>
          For <code>{place.name}</code> in <code>{place.path}</code>
        </>
      )
  }
}
