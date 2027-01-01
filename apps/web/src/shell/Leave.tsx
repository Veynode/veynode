import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Button } from "@veynode/ui"

import { nodeMutation } from "../data/queries"
import { accountQuery } from "./account"

/** Who is in the wrong account gets out of it here: without a computer, or before this one is let in. */
export function Leave({ email, className }: { email: string; className: string }) {
  const queries = useQueryClient()
  const leaving = useMutation({
    ...nodeMutation("account/sign_out"),
    onSuccess: () => queries.invalidateQueries(accountQuery),
  })
  return (
    <div className={`flex max-w-full items-center text-sm text-muted-foreground ${className}`}>
      <p className="min-w-0 max-w-full truncate">{email}</p>
      <Button variant="ghost" size="sm" disabled={leaving.isPending} onClick={() => leaving.mutate({})}>
        Sign out
      </Button>
    </div>
  )
}
