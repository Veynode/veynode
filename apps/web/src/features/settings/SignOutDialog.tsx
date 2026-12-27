import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle } from "@veynode/ui"

import { useAccountChange } from "./InAccount"

/** Asks before the computer this page comes from leaves the account: whoever does it from afar cannot come back. */
export const SignOutDialog: OverlayComponent = ({ close }) => {
  const leaving = useAccountChange("account/sign_out", close)
  return (
    <>
      <DialogHeader>
        <DialogTitle>Sign this computer out?</DialogTitle>
        <DialogDescription>
          Your other devices cannot use it any more, until you add it again. Its chats stay on it.
        </DialogDescription>
      </DialogHeader>
      <DialogAnswers>
        <Button variant="destructive" size="lg" busy={leaving.isPending} onClick={() => leaving.mutate({})}>
          Sign out
        </Button>
      </DialogAnswers>
    </>
  )
}
