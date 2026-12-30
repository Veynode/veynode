import { useQuery } from "@tanstack/react-query"
import type { ComponentProps } from "react"

import { PROVIDER_NAMES } from "../../data/to-provider"
import { accountQuery } from "../../shell/account"
import { PasswordField } from "../../shell/Labeled"

type OwnPasswordProps = Omit<ComponentProps<typeof PasswordField>, "autoComplete" | "required">

/** For the password of who is signed in, or, where that is turned off, the recovery code in its place. */
export function OwnPassword(props: OwnPasswordProps) {
  const { passwordOff } = useQuery(accountQuery).data ?? {}
  return (
    <>
      <PasswordField
        {...props}
        {...(passwordOff && { label: "Recovery code" })}
        autoComplete="current-password"
        required
      />
      {!passwordOff && (
        <p className="-mt-2 text-sm text-muted-foreground">With {PROVIDER_NAMES}, type your recovery code.</p>
      )}
    </>
  )
}
