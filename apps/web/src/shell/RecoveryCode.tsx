import { Button, keepFile, useCopy } from "@veynode/ui"
import { useAtomValue } from "jotai"
import { useState } from "react"

import { PROVIDER_NAMES } from "../data/to-provider"
import { unsavedCode } from "./account"

const fileOf = (code: string, email = "") =>
  new File(
    [
      `Veynode recovery code\n\nCode: ${code}\nAccount: ${email}\n\n`,
      `It opens your account on a new device when you sign in with ${PROVIDER_NAMES}, and when you forgot your password.\n`,
      "If you set a new password with it, you get a new code.\n",
      "Keep it where nobody else finds it.\n",
    ],
    "veynode-recovery-code.txt",
    { type: "text/plain" },
  )

/**
 * A recovery code that was just made, for the only time. Its title is up to who shows it. The person goes on once they have
 * copied or downloaded it: without it nobody can open the account for them.
 */
export function RecoveryCode({ code, onSaved }: { code: string; onSaved: () => void }) {
  const email = useAtomValue(unsavedCode)
  const [copied, copy] = useCopy("Could not copy. Select the code instead")
  const [isKept, setKept] = useState(false)
  const keep = async (done: Promise<boolean>) => {
    if (await done) setKept(true)
  }
  return (
    <div className="flex w-full flex-col gap-4">
      <p className="text-center text-sm text-balance text-muted-foreground">
        You need it on each new device if you sign in with {PROVIDER_NAMES}, and if you forget your password or turn it
        off. Keep it in a safe place: it is not shown again.
      </p>
      <code
        // Also with the keys, where the button cannot.
        onCopy={() => setKept(true)}
        className="rounded-xl bg-muted px-2 py-4 text-center font-mono text-sm font-semibold wrap-anywhere select-all"
      >
        {code}
      </code>
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" onClick={() => void keep(copy(code))}>
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button variant="outline" size="lg" onClick={() => void keep(keepFile(fileOf(code, email)))}>
            Download
          </Button>
        </div>
        <Button size="lg" disabled={!isKept} onClick={onSaved}>
          {isKept ? "I saved it" : "Copy or download it first"}
        </Button>
      </div>
    </div>
  )
}
