import { useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"
import { useSetAtom } from "jotai"

import { accountQuery, newRecoveryCode } from "../../shell/account"
import { useShake } from "../../shell/use-shake"
import { passwordIn, Whose } from "../../shell/Whose"
import { useAccountChange } from "./InAccount"
import { OwnPassword } from "./OwnPassword"

/** Asks before the password goes, and then shows the recovery code that is in its place. */
export const PasswordOffDialog: OverlayComponent = ({ close }) => {
  const { email = "" } = useQuery(accountQuery).data ?? {}
  const setCode = useSetAtom(newRecoveryCode)
  // Not shown here, as in `RecoveryCodeDialog`.
  const turning = useAccountChange("account/password_off", ({ code }) => {
    close()
    setCode({ code, email })
  })
  const field = useShake(turning.error)
  return (
    <>
      <DialogHeader>
        <DialogTitle>Turn off your password?</DialogTitle>
        <DialogDescription>
          It stops working, and you get a new recovery code. Sign in with a passkey, from another device, or with your
          email and that code. Other browsers may have to sign in again.
        </DialogDescription>
      </DialogHeader>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!turning.isPending) turning.mutate({ password: passwordIn(e.currentTarget) })
        }}
      >
        <Whose email={email} />
        <OwnPassword ref={field} enterKeyHint="done" />
        <Button type="submit" size="lg" busy={turning.isPending}>
          Turn off
        </Button>
      </form>
    </>
  )
}
