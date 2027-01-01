import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { LonePage } from "@veynode/navigation/react"
import type { OnlyControlled } from "@veynode/protocol"
import { Button, Sticker } from "@veynode/ui"
import { useState } from "react"

import { useNode, usePlaces } from "../../data/node"
import { nodeMutation } from "../../data/queries"
import { accountQuery } from "../../shell/account"
import { Heading } from "../../shell/Heading"

type ControlledPageProps = OnlyControlled & {
  /** The person wants the whole app here all the same: its chats and settings work on this computer too. */
  onOpen: () => void
}

/** On a computer that is only controlled, in place of the app: nobody sits there to use it. */
export function ControlledPage({ reached, onOpen }: ControlledPageProps) {
  const { status } = useNode()
  // As the person calls it.
  const name = usePlaces().find((place) => place.id === undefined)?.name || "This computer"
  const email = useQuery(accountQuery).data?.email
  const [isLeaving, setLeaving] = useState(false)
  const queries = useQueryClient()
  const leaving = useMutation({
    ...nodeMutation("account/sign_out"),
    onSuccess: () => queries.invalidateQueries(accountQuery),
  })
  const [title, detail] =
    status !== "online"
      ? ["Veynode does not answer", "It may have been stopped on this computer. This page keeps trying."]
      : reached
        ? [`${name} is ready`, "Your other devices can use this computer. It can use none of them."]
        : [`${name} is not connected`, "Your other devices may not reach this computer now. It keeps trying."]
  return (
    <LonePage role="main" data-slot="lone-page">
      <div className="h-full overflow-y-auto overscroll-contain">
        <div
          data-in-middle="alone"
          className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-4 pt-[calc(var(--stack-inset-top,0px)+24px)] pb-[calc(var(--stack-inset-bottom,0px)+24px)] md:px-0"
        >
          <div data-slot="lone-sheet" className="flex w-full flex-col items-center gap-6 md:p-8">
            <div className={status === "online" && reached ? "" : "opacity-50 grayscale"}>
              <Sticker kind="laptop" size={88} />
            </div>
            <div role="status">
              <Heading title={isLeaving ? "Sign this computer out?" : title}>
                {isLeaving ? "Your other devices cannot use it any more, until you add it again." : detail}
              </Heading>
            </div>
            {isLeaving ? (
              <div className="flex w-full max-w-sm flex-col gap-1">
                <Button variant="destructive" size="lg" busy={leaving.isPending} onClick={() => leaving.mutate({})}>
                  Sign out
                </Button>
                <Button variant="ghost" size="lg" disabled={leaving.isPending} onClick={() => setLeaving(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <>
                <Button variant="outline" size="lg" onClick={onOpen}>
                  Open Veynode here
                </Button>
                <div className="flex max-w-full flex-col items-center text-sm text-muted-foreground">
                  {email && <p className="max-w-full truncate">{email}</p>}
                  <Button variant="ghost" size="sm" disabled={status !== "online"} onClick={() => setLeaving(true)}>
                    Sign out
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </LonePage>
  )
}
