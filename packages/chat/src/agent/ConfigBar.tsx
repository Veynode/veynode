import type { ContextReport, QuotaLimit, SessionConfigOption, SessionState } from "@veynode/protocol"
import {
  Context,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSub,
  DropdownMenuSubContent,
  Skeleton,
  useIsMobile,
} from "@veynode/ui"
import { ChevronDownIcon, SlidersHorizontalIcon } from "lucide-react"
import type { ReactNode } from "react"

import {
  modeNameOf,
  modeTitleOf,
  nameOf,
  type OnConfigure,
  placedIn,
  type Select,
  Setting,
  SettingTrigger,
  SubTrigger,
  SwitchItem,
} from "./choices"
import { ModelMenu } from "./ModelMenu"
import { type OtherAgent, pagesOf, SettingSheet, SeveralRows } from "./SettingSheet"
import { limitInWords } from "./usage"

export type ConfigBarProps = {
  state: SessionState
  onConfigure: OnConfigure
  /** What fills the context, null when the agent does not say. `onOpen`: the person wants to see it. */
  context: {
    details: ContextReport | null | undefined
    failed?: boolean
    /** What is left of the agent's account, null when it does not say. */
    limits?: QuotaLimit[] | null | undefined
    /** What there is to know of them. */
    limitsNote?: string | undefined
    onOpen?: () => void
  }
  end?: ReactNode
}

/**
 * Under the composer: the agent's settings, as the agent offers them, and how full its context is. On a phone the mode
 * is behind the + (`AddMenu`), a chat has the rest in its composer (`ComposerSettings`), and in a side chat the buttons
 * are only words, without arrows, or they would not fit.
 */
export function ConfigBar({ state, onConfigure, context, end }: ConfigBarProps) {
  const phone = useIsMobile()
  const { config, usage, starting } = state
  const full = contextOf(usage, context)
  const { mode, model, effort, switches, rest } = placedIn(config)
  return (
    <div data-slot="config-bar" data-config-bar="" aria-busy={starting}>
      {/* Where the buttons will be, until the agent says what it can be set to. */}
      {starting && config.length === 0 && (
        <>
          {!phone && <Skeleton className="mx-2 h-3 w-10" />}
          <Skeleton className="mx-2 h-3 w-24" />
        </>
      )}
      {mode && !phone && <ModeMenu mode={mode} onConfigure={onConfigure} />}
      {model && <ModelMenu model={model} effort={effort} switches={switches} others={rest} onConfigure={onConfigure} />}
      {rest.length > 0 && !(phone && model) && <RestMenu options={rest} onConfigure={onConfigure} />}
      {(full || end) && (
        <span className="ml-auto flex min-w-0 items-center gap-0.5">
          {end}
          {full && <Context {...full} />}
        </span>
      )}
    </div>
  )
}

type ComposerSettingsProps = Omit<ConfigBarProps, "end"> & { other: OtherAgent | undefined }

/** The model and how full the context is, in the composer. Its sheet has the mode and the agent too. */
export function ComposerSettings({ state, onConfigure, context, other }: ComposerSettingsProps) {
  const { mode, model, effort, switches, rest } = placedIn(state.config)
  const full = contextOf(state.usage, context)
  if (!model)
    return (
      <>
        {full && <Context {...full} />}
        {rest.length > 0 && <RestMenu options={rest} onConfigure={onConfigure} />}
      </>
    )
  return (
    <div data-slot="composer-model">
      <ModelMenu
        model={model}
        effort={effort}
        switches={switches}
        others={rest}
        onConfigure={onConfigure}
        mode={mode}
        other={other}
        context={full}
        inside
      />
    </div>
  )
}

const contextOf = (usage: SessionState["usage"], { limits, ...context }: ConfigBarProps["context"]) =>
  usage ? { ...usage, limits: limits && limits.map(limitInWords), ...context } : undefined

function ModeMenu({ mode, onConfigure }: { mode: Select; onConfigure: OnConfigure }) {
  return (
    <DropdownMenu>
      <SettingTrigger label={`${modeTitleOf(mode)}: ${modeNameOf(mode)}`}>
        <span className="truncate">{modeNameOf(mode)}</span>
        <ChevronDownIcon />
      </SettingTrigger>
      <DropdownMenuContent side="top" className="w-72">
        <Setting label={modeTitleOf(mode)} option={mode} onConfigure={onConfigure} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The settings that have no button of their own. */
function RestMenu({ options, onConfigure }: { options: SessionConfigOption[]; onConfigure: OnConfigure }) {
  const phone = useIsMobile()
  const label = "More settings"
  if (phone)
    return (
      <SettingSheet
        label={label}
        button={<SlidersHorizontalIcon />}
        title={label}
        pages={pagesOf(options, onConfigure)}
      >
        {({ go }) => <SeveralRows options={options} onConfigure={onConfigure} go={go} />}
      </SettingSheet>
    )
  return (
    <DropdownMenu>
      <SettingTrigger label={label}>
        <SlidersHorizontalIcon />
      </SettingTrigger>
      <DropdownMenuContent side="top" className="w-60">
        {options.map((option) =>
          option.type === "boolean" ? (
            <SwitchItem key={option.id} option={option} onConfigure={onConfigure} />
          ) : (
            <DropdownMenuSub key={option.id}>
              <SubTrigger name={option.name} value={nameOf(option)} />
              <DropdownMenuSubContent className="w-60">
                <Setting option={option} onConfigure={onConfigure} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
