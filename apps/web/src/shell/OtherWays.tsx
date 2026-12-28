import { useMutation } from "@tanstack/react-query"
import type { Provider, SignedInAs } from "@veynode/protocol"
import { Button } from "@veynode/ui"

import { hasPasskeys } from "../data/far/passkeys"
import { keepAsking } from "../data/mailed-link"
import { PROVIDERS } from "../data/social"
import { goToProvider, hasProviders } from "../data/to-provider"
import { PasskeyButton } from "./PasskeyButton"
import { ProviderMark } from "./ProviderMark"

type OtherWaysProps = { disabled: boolean; isNew?: boolean; onSignedIn: (said: SignedInAs) => void }

/** The ways in without a password. Only a gateway's page loads them: they belong to its address. `isNew`: makes an account. */
export function OtherWays({ disabled, isNew = false, onSignedIn }: OtherWaysProps) {
  const isPasskeyOffered = !isNew && hasPasskeys()
  const going = useMutation({
    mutationFn: async (provider: Provider) => {
      keepAsking()
      await goToProvider(provider)
    },
  })
  if (!hasProviders() && !isPasskeyOffered) return null
  const button = ({ id, name }: (typeof PROVIDERS)[number]) => (
    <Button
      key={id}
      type="button"
      variant="outline"
      size="lg"
      aria-label={`Continue with ${name}`}
      disabled={disabled || going.isPending}
      onClick={() => going.mutate(id)}
    >
      <ProviderMark of={id} />
      {name}
    </Button>
  )
  return (
    <>
      <div className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        or
      </div>
      {hasProviders() && <div className="grid auto-cols-fr grid-flow-col gap-2">{PROVIDERS.map(button)}</div>}
      {isPasskeyOffered && <PasskeyButton disabled={disabled} onSignedIn={onSignedIn} />}
    </>
  )
}
