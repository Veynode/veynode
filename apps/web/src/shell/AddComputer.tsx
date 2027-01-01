import type { ComputerLook } from "@veynode/protocol"
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Input,
  Spinner,
  Sticker,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useCopy,
} from "@veynode/ui"
import { ChevronDownIcon } from "lucide-react"
import type { ReactNode } from "react"

import { COMPUTERS, IconChoice, MACS } from "./IconChoice"
import { type Guide, GuideLink, OtherWay, StoreButton, unixGuide } from "./InstallSteps"
import { lookOf } from "./look"
import { OnlyControlled } from "./OnlyControlled"
import { type AddingComputer, type Line, useAddComputer, type Way } from "./use-add-computer"

/** The ways to add a computer to the account, in a dialog. */
export function AddComputer() {
  const adding = useAddComputer()
  const { way, setWay, email, lines, hasLine, isInStore, wantsLine, setWantsLine, failure, waits, onCopied } = adding
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <Tabs value={way} onValueChange={(value) => setWay(value as Way)} className="gap-4">
        <WayTabs className="w-full" />
        <TabsContent value="unix">
          <ByLine line={lines.unix} onCopied={onCopied} guide={unixGuide()}>
            In <b>Terminal</b> on that computer
          </ByLine>
        </TabsContent>
        <TabsContent value="windows">
          <div className="flex flex-col gap-3">
            {hasLine ? (
              <ByLine line={lines.windows} onCopied={onCopied} guide="windows">
                In <b>PowerShell</b> on that computer
              </ByLine>
            ) : (
              <FromStore email={email} />
            )}
            {isInStore && <OtherWay wantsLine={wantsLine} onChange={setWantsLine} />}
          </div>
        </TabsContent>
        <TabsContent value="agent">
          <ByLine line={lines.agent} onCopied={onCopied} button="Copy prompt">
            For a coding agent on that computer
          </ByLine>
        </TabsContent>
      </Tabs>
      {!hasLine ? null : failure !== undefined ? (
        <div role="alert" className="flex items-center justify-between gap-3 pl-3 text-sm text-muted-foreground">
          <p className="min-w-0 wrap-anywhere">{failure}</p>
          <Button variant="outline" disabled={adding.isFetching} onClick={adding.retry}>
            Try again
          </Button>
        </div>
      ) : (
        waits && (
          <div
            role="status"
            className="flex items-center gap-2 px-3 text-sm text-muted-foreground [&_b]:font-medium [&_b]:text-foreground"
          >
            <Spinner className="flex-none" />
            <Waits for={waits} />
          </div>
        )
      )}
      {hasLine && (
        <Collapsible>
          <OptionsTrigger className="w-full" />
          <AddOptions {...adding.options} />
        </Collapsible>
      )}
    </div>
  )
}

export const WayTabs = ({ className }: { className?: string }) => (
  <TabsList className={className}>
    <TabsTrigger value="unix">Mac, Linux</TabsTrigger>
    <TabsTrigger value="windows">Windows</TabsTrigger>
    <TabsTrigger value="agent">With AI</TabsTrigger>
  </TabsList>
)

export const Waits = ({ for: how }: { for: NonNullable<AddingComputer["waits"]> }) =>
  how === "long" ? (
    <p>Still nothing? Look there: it may wait for your y, or say what went wrong. Then copy and run it again.</p>
  ) : (
    <p>
      Waiting for that computer. If it asks, type <b>y</b> there.
    </p>
  )

/** With `AddOptions` in a `Collapsible`. */
export const OptionsTrigger = ({ className }: { className?: string }) => (
  <CollapsibleTrigger render={<Button variant="ghost" className={`text-muted-foreground ${className ?? ""}`} />}>
    Options
    <ChevronDownIcon data-chevron />
  </CollapsibleTrigger>
)

export const AddOptions = ({ look, controlled, setLook, setControlled }: AddingComputer["options"]) => (
  <CollapsibleContent>
    <div className="flex flex-col gap-3 pt-3">
      <Look look={look} onChange={setLook} />
      <OnlyControlled checked={controlled} onChange={setControlled} />
    </div>
  </CollapsibleContent>
)

/** Without a line there is no code: whoever signs in there has the computer in the account. */
const FromStore = ({ email }: { email: string }) => (
  <>
    <StoreButton />
    <StoreSteps email={email} />
  </>
)

export const StoreSteps = ({ email }: { email: string }) => (
  <p
    data-part="steps"
    className="px-3 text-sm text-muted-foreground [&_b]:font-medium [&_b]:wrap-anywhere [&_b]:text-foreground"
  >
    Install it on that computer. Then sign in there under <b>Settings, Account</b> as <b>{email}</b>.
  </p>
)

/** What the computer is to be called and look like. Left alone, it is called as its system says. */
function Look({ look, onChange }: { look: ComputerLook; onChange: (look: ComputerLook) => void }) {
  return (
    <Collapsible className="flex flex-col gap-3">
      <div data-keyboard-field="" className="flex items-center gap-2">
        <CollapsibleTrigger
          render={<Button variant="secondary" size="icon" aria-label="Icon" title="Icon" className="flex-none" />}
        >
          <Sticker {...lookOf(look.icon, "desktop-any")} size={24} />
        </CollapsibleTrigger>
        <Input
          aria-label="Name of the computer"
          placeholder="Name (optional)"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={100}
          value={look.name ?? ""}
          onChange={(event) => onChange({ ...look, name: event.target.value })}
        />
      </div>
      <CollapsibleContent>
        <IconChoice
          icon={look.icon}
          kinds={{ ...MACS, ...COMPUTERS }}
          usual="desktop-any"
          usualVaries
          independent
          onChoose={(icon) => onChange({ ...look, icon: icon ?? undefined })}
        />
      </CollapsibleContent>
    </Collapsible>
  )
}

/** `prompt`: what the shell has before it, which is not copied. */
type CodeProps = { line: Line; onCopied: () => void; prompt?: string | undefined; className?: string }

/** It is copied whole, also by hand. */
export const Code = ({ line: { whole, shown }, onCopied, prompt, className }: CodeProps) => (
  <code
    data-prompt={prompt}
    className={className}
    onCopy={(event) => {
      event.preventDefault()
      if (whole === undefined) return
      event.clipboardData.setData("text/plain", whole)
      onCopied()
    }}
  >
    {shown}
  </code>
)

type CopyProps = { line: Line; onCopied: () => void; children: ReactNode; className?: string }

export function CopyLine({ line: { whole }, onCopied, children, className }: CopyProps) {
  const [copied, copy] = useCopy("Could not copy. Select the text instead")
  return (
    <Button
      size="lg"
      className={className}
      disabled={whole === undefined}
      onClick={() => {
        if (whole === undefined) return
        onCopied()
        void copy(whole)
      }}
    >
      {copied ? "Copied" : children}
    </Button>
  )
}

type ByLineProps = {
  /** What to do with it. */
  children: ReactNode
  line: Line
  button?: string
  guide?: Guide
  onCopied: () => void
}

function ByLine({ children, line, button = "Copy command", guide, onCopied }: ByLineProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3 px-3 text-muted-foreground [&_b]:font-medium [&_b]:text-foreground">
        <p className="min-w-0">{children}</p>
        {guide && <GuideLink guide={guide} />}
      </div>
      <Code
        line={line}
        onCopied={onCopied}
        className="max-h-56 overflow-y-auto overscroll-contain rounded-xl bg-muted p-3 font-mono text-sm wrap-anywhere whitespace-pre-wrap select-all"
      />
      <CopyLine line={line} onCopied={onCopied} className="w-full">
        {button}
      </CopyLine>
    </div>
  )
}
