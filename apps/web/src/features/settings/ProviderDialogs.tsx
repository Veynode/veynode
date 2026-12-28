import { useMutation, useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"

import { PROVIDERS } from "../../data/social"
import { connectProvider } from "../../data/to-provider"
import { accountQuery } from "../../shell/account"
import { CodeToo, PasswordField } from "../../shell/Labeled"
import { Missing } from "../../shell/Missing"
import { passwordIn, Whose } from "../../shell/Whose"
import { useAccountChange } from "./InAccount"

const NONE = <Missing>This cannot be connected here</Missing>

/** Asks for the password and leaves for the provider. `overlay.param`: which. */
export const ConnectDialog: OverlayComponent = ({ overlay }) => {
  const { email = "" } = useQuery(accountQuery).data ?? {}
  const connecting = useMutation({ mutationFn: connectProvider })
  const found = PROVIDERS.find(({ id }) => id === overlay.param)
  if (!found) return NONE
  const { id, name } = found
  // The page is about to go.
  const isLeaving = connecting.isPending || connecting.isSuccess
  return (
    <>
      <DialogHeader>
        <DialogTitle>Connect {name}</DialogTitle>
        <DialogDescription>
          Then you can sign in with it, also if it has another email address. A new device still asks for your recovery
          code or password.
        </DialogDescription>
      </DialogHeader>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!isLeaving) connecting.mutate({ provider: id, password: passwordIn(e.currentTarget) })
        }}
      >
        <Whose email={email} />
        <PasswordField autoComplete="current-password" enterKeyHint="go" required />
        <CodeToo />
        <Button type="submit" size="lg" busy={isLeaving}>
          Continue to {name}
        </Button>
      </form>
    </>
  )
}

/** `overlay.param`: which. */
export const DisconnectDialog: OverlayComponent = ({ overlay, close }) => {
  const { email = "" } = useQuery(accountQuery).data ?? {}
  const disconnecting = useAccountChange("account/disconnect", close)
  const found = PROVIDERS.find(({ id }) => id === overlay.param)
  if (!found) return NONE
  const { id, name } = found
  return (
    <>
      <DialogHeader>
        <DialogTitle>Disconnect {name}?</DialogTitle>
        <DialogDescription className="wrap-anywhere">
          Then you sign in with {email} and your password, or your recovery code if you never set one. Devices that are
          signed in stay so. If your {name} account has this same address, signing in with it connects it again.
        </DialogDescription>
      </DialogHeader>
      <DialogAnswers>
        <Button
          variant="destructive"
          size="lg"
          busy={disconnecting.isPending}
          onClick={() => disconnecting.mutate({ provider: id })}
        >
          Disconnect
        </Button>
      </DialogAnswers>
    </>
  )
}
