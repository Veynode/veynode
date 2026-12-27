import { useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"
import { useState } from "react"

import { accountQuery } from "../../shell/account"
import { Missing } from "../../shell/Missing"
import { useAccountChange } from "./InAccount"

/** Asks before a passkey goes: it cannot be brought back, only made anew. `overlay.param`: which. */
export const RemovePasskeyDialog: OverlayComponent = ({ overlay, close }) => {
  const { data: account } = useQuery(accountQuery)
  const removing = useAccountChange("account/remove_passkey", close)
  const passkey = account?.passkeys.find(({ id }) => id === overlay.param)
  // It is still named while the dialog leaves.
  const [shown, setShown] = useState(passkey)
  if (passkey && passkey !== shown) setShown(passkey)
  if (!shown)
    return (
      <Missing>{account === undefined ? "Remove a passkey" : "This passkey is not in your account any more"}</Missing>
    )
  const { id, name } = shown
  return (
    <>
      <DialogHeader>
        <DialogTitle className="line-clamp-2 wrap-anywhere">Remove the passkey “{name}”?</DialogTitle>
        <DialogDescription>You cannot sign in with it any more. Devices that are signed in stay so.</DialogDescription>
      </DialogHeader>
      <DialogAnswers>
        <Button variant="destructive" size="lg" busy={removing.isPending} onClick={() => removing.mutate({ id })}>
          Remove
        </Button>
      </DialogAnswers>
    </>
  )
}
