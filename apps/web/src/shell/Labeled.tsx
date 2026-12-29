import { Button, Input } from "@veynode/ui"
import { EyeIcon, EyeOffIcon } from "lucide-react"
import { type ComponentProps, type ReactNode, useId, useState } from "react"

import { PROVIDER_NAMES } from "../data/to-provider"

/** A field with its name above it. */
export function Labeled({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div data-keyboard-field="" className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-muted-foreground">
        {label}
      </label>
      {children(id)}
    </div>
  )
}

/** Under a field for the password of who is signed in. */
export const CodeToo = () => (
  <p className="-mt-2 text-sm text-muted-foreground">With {PROVIDER_NAMES}, type your recovery code.</p>
)

type PasswordFieldProps = Omit<ComponentProps<typeof Input>, "id" | "type"> & {
  label?: string
  /** What a password manager does with it. */
  autoComplete: "current-password" | "new-password"
  /** Across from its name. The Tab key comes there after the field. */
  aside?: ReactNode
}

/** It can be looked at: nobody is asked to write a new one twice, and on a phone it is easily another one. */
export function PasswordField({ label = "Password", aside, ...props }: PasswordFieldProps) {
  const [isShown, setShown] = useState(false)
  return (
    <Labeled label={label}>
      {(id) => (
        <div className="relative">
          <Input
            name="password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="pr-11"
            {...props}
            id={id}
            type={isShown ? "text" : "password"}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            tabIndex={-1}
            className="absolute inset-y-0 right-1 my-auto text-muted-foreground"
            aria-label={isShown ? "Hide the password" : "Show the password"}
            // The keyboard stays.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => setShown(!isShown)}
          >
            {isShown ? <EyeOffIcon /> : <EyeIcon />}
          </Button>
          {aside && <div className="absolute right-0 bottom-full mb-1.5 flex h-5 items-center">{aside}</div>}
        </div>
      )}
    </Labeled>
  )
}
