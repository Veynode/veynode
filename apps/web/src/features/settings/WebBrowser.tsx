import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AUTO_ENGINE,
  engineOf,
  GUARDS_BROWSERS,
  isLocalAddress,
  isOfSite,
  LINK_PAGE,
  OWN_ENGINE,
  type WebEngines,
  type WebLink,
  YOURS_ENGINE,
} from "@veynode/protocol"
import { Button, Progress, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch } from "@veynode/ui"
import {
  AppWindowIcon,
  CookieIcon,
  DownloadIcon,
  GlobeIcon,
  LayoutGridIcon,
  LinkIcon,
  LockIcon,
  LockOpenIcon,
  LogOutIcon,
  SparklesIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { type Place, placeKey, yoursAt } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { windowBridge } from "../../data/web"
import { useAppNavigator } from "../../navigation"
import { BrowserIcon } from "./BrowserIcon"
import { PerComputer } from "./PerComputer"
import { sitesQuery } from "./queries"
import { Row, RowActions, Rows, Section } from "./Rows"

/** What shows the web pages of the tabs beside the chats, on each computer. */
export function WebBrowser() {
  return (
    <PerComputer>
      {(place) => (
        <div className="flex flex-col gap-3">
          <Browser place={place} />
          <Sites place={place} />
        </div>
      )}
    </PerComputer>
  )
}

const nameOf = ({ found }: WebEngines, id: string | undefined) =>
  id === OWN_ENGINE ? "Veynode" : (found.find((one) => one.id === id)?.name ?? "None")

function Browser({ place }: { place: Place }) {
  const { isHere, node, view } = place
  const { webEngines, config, hasDesktop } = view
  const set = useMutation(nodeMutation("config/set", node))
  const open = useMutation(nodeMutation("window/open", node))
  const put = useMutation(nodeMutation("window/place", node))
  if (!webEngines) return null
  const { own, found } = webEngines
  const { engine } = config.web
  const automatic = engineOf(webEngines, { engine: AUTO_ENGINE })
  const auto = nameOf(webEngines, automatic)
  const yours = yoursAt(place)
  // Where Veynode has none of its own yet, it starts one that is installed, without what the person has in theirs.
  const isEmpty = found.some(({ id }) => id === automatic)
  const choices: { id: string; name: string; icon: ReactNode; note?: string }[] = [
    { id: AUTO_ENGINE, name: "Automatic", icon: <SparklesIcon />, note: isEmpty ? `Empty ${auto}` : auto },
    ...(own.isInstalled ? [{ id: OWN_ENGINE, name: "Veynode", icon: <BrowserIcon id={OWN_ENGINE} /> }] : []),
    ...found.map(({ id, name }) => ({
      ...{ id: YOURS_ENGINE + id, name, icon: <BrowserIcon id={id} /> },
      note: "With your sign-ins",
    })),
    // As it was chosen in an earlier version.
    ...found
      .filter(({ id, onlyYours }) => id === engine && !onlyYours)
      .map(({ id, name }) => ({ id, name: `Empty ${name}`, icon: <BrowserIcon id={id} /> })),
  ]
  // One that was chosen and is not there any more.
  const isThere = choices.some(({ id }) => id === engine)
  const chosen = isThere ? engine : AUTO_ENGINE
  return (
    <Rows>
      <Row
        icon={<GlobeIcon />}
        name="Open pages in"
        detail={
          yours ? "With your sign-ins there" : chosen === AUTO_ENGINE && automatic && (isEmpty ? `Empty ${auto}` : auto)
        }
        problem={!isThere && "Not there"}
        reason="It is not on this computer any more. Another one shows the pages until then."
      >
        {found.length > 0 || own.isInstalled ? (
          <Select value={chosen} onValueChange={(engine) => engine && set.mutate({ web: { engine } })}>
            <SelectTrigger aria-label="Open pages in" className="max-w-44">
              {/* Which one that is stands under the row's name: a phone has no room for both here. */}
              <SelectValue>
                {(value: string) => {
                  const one = choices.find(({ id }) => id === value)
                  return (
                    <>
                      {one?.icon}
                      <span className="truncate">{one?.name}</span>
                    </>
                  )
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="end" className="w-auto max-w-(--available-width) min-w-(--anchor-width)">
              {choices.map(({ id, name, icon, note }) => (
                <SelectItem key={id} value={id}>
                  <span className="flex items-center gap-2">
                    {icon}
                    {name}
                    {/* Not a colour: the row under the pointer sets that of all in it. */}
                    {note && <span className="opacity-60">{note}</span>}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="text-muted-foreground">None</span>
        )}
      </Row>
      {yours && <YourBrowser place={place} name={yours.name} />}
      <OwnBrowser place={place} own={own} />
      {isHere && own.isInstalled && hasDesktop !== false && !windowBridge() && (
        <Row icon={<AppWindowIcon />} name="Veynode in a window" detail="Or type vn desktop">
          <Button size="sm" variant="outline" busy={open.isPending} onClick={() => open.mutate({})}>
            Open
          </Button>
        </Row>
      )}
      {isHere && own.isInstalled && own.isPlaced !== undefined && (
        <Row icon={<LayoutGridIcon />} name="Show among your apps" detail="Open Veynode without a command">
          <Switch
            aria-label="Show Veynode among your apps"
            checked={own.isPlaced}
            disabled={put.isPending}
            onCheckedChange={(on) => put.mutate({ on })}
          />
        </Row>
      )}
      <ClearData place={place} />
    </Rows>
  )
}

/** The connection with the person's own browser, which asks them for it. */
function YourBrowser({ place, name }: { place: Place; name: string }) {
  const connect = useMutation(nodeMutation("web/link", place.node))
  const { link } = place.view.webEngines ?? {}
  const where = place.isHere ? "this computer" : place.name
  const details: { [state in WebLink | "none"]?: string } = {
    none: "Not connected yet",
    asks: `Allow it in ${name}`,
    on: "Connected",
  }
  return (
    <Row
      icon={<LinkIcon />}
      name="Connection"
      detail={details[link ?? "none"]}
      problem={link === "off" ? "Off" : link === "refused" && "Refused"}
      reason={
        link === "off"
          ? `Open ${name} on ${where}. If it is open, go to ${LINK_PAGE} in it and switch on “Allow remote debugging for this browser instance”.`
          : `${name} asked whether Veynode may connect, and nobody allowed it.`
      }
    >
      <Button
        size="sm"
        variant="outline"
        busy={connect.isPending}
        disabled={link === "asks"}
        onClick={() => connect.mutate({ on: link !== "on" })}
      >
        {link === "on" ? "Disconnect" : "Connect"}
      </Button>
    </Row>
  )
}

/** Says also how much of it is here, as a bar that hardly moves looks as if nothing came. */
const sizeOf = ({ bytes, coming }: WebEngines["own"]) => {
  const all = `${Math.round(bytes / 1e6)} MB`
  return coming === undefined ? all : `${Math.round((bytes * coming) / 1e6)} of ${all}`
}

/** Electron: it comes when somebody wants it, and goes again. */
function OwnBrowser({ place, own }: { place: Place; own: WebEngines["own"] }) {
  const install = useMutation(nodeMutation("web/install", place.node))
  const remove = useMutation(nodeMutation("web/uninstall", place.node))
  const isComing = own.coming !== undefined
  // It is the ground this page stands on.
  const isInUse = place.isHere && windowBridge() !== undefined
  return (
    <Row
      icon={<DownloadIcon />}
      name="Veynode's browser"
      detail={own.isInstalled && !isComing ? "Electron" : `Electron, ${sizeOf(own)}`}
    >
      {isComing ? (
        <Progress aria-label="Installing" value={Math.round((own.coming ?? 0) * 100)} className="w-20" />
      ) : own.isInstalled ? (
        !isInUse && (
          <Button size="sm" variant="outline" busy={remove.isPending} onClick={() => remove.mutate({})}>
            Remove
          </Button>
        )
      ) : (
        <Button size="sm" variant="outline" busy={install.isPending} onClick={() => install.mutate({})}>
          Install
        </Button>
      )}
    </Row>
  )
}

function ClearData({ place }: { place: Place }) {
  const navigator = useAppNavigator()
  const yours = yoursAt(place)
  return (
    <Row icon={<CookieIcon />} name="Cookies and site data" detail={yours && `Not those of your ${yours.name}`}>
      <Button
        size="sm"
        variant="outline"
        onClick={() => navigator.openOverlay("clear-web-data", { param: placeKey(place) })}
      >
        Clear
      </Button>
    </Row>
  )
}

/** Where the person is signed in, as far as anybody can tell that from outside. */
function Sites({ place }: { place: Place }) {
  const { data } = useQuery(sitesQuery(place))
  // One that the person keeps from agents stays here without a sign-in too, or they could not take that back.
  const all = [...new Set([...(data?.sites ?? []), ...(place.view.config.web.closedToAgents ?? [])])].sort()
  if (!data || all.length === 0) return null
  const yours = yoursAt(place)
  return (
    <Section name="Sites" note={yours ? "In Veynode's browser" : "They may know who you are"}>
      <Rows>
        {all.map((site) => (
          <Site key={site} place={place} site={site} hasSomething={data.sites.includes(site)} />
        ))}
      </Rows>
      {place.view.config.web.closedToAgents.length > 0 && place.view.protocol >= GUARDS_BROWSERS && (
        <p className="px-3 pt-1 text-sm text-muted-foreground">
          What you keep from agents, computer use leaves alone too, where the browser shows its address.
        </p>
      )}
    </Section>
  )
}

function Site({ place, site, hasSomething }: { place: Place; site: string; hasSomething: boolean }) {
  const { node, view } = place
  const { closedToAgents } = view.config.web
  const queries = useQueryClient()
  const set = useMutation(nodeMutation("config/set", node))
  const signOut = useMutation({
    ...nodeMutation("web/sign_out", node),
    // Not asked again: one that is open somewhere may keep something new at once, of nobody in particular.
    onSuccess: () =>
      queries.setQueryData(
        sitesQuery(place).queryKey,
        (was) => was && { sites: was.sites.filter((one) => one !== site) },
      ),
  })
  // An agent sees the pages of this computer without a question: it is what builds them.
  const isOurs = isLocalAddress(`http://${site}`)
  const isClosed = closedToAgents.some((one) => isOfSite(site, one))
  const close = () => [...closedToAgents.filter((one) => !isOfSite(one, site)), site]
  const open = () => closedToAgents.filter((one) => !isOfSite(site, one))
  return (
    <Row
      icon={<GlobeIcon />}
      name={site}
      detail={isOurs ? undefined : isClosed ? "Kept from agents" : "Agents ask you in each chat"}
    >
      <RowActions
        of={site}
        actions={[
          !isOurs && {
            name: isClosed ? "Let agents ask" : "Keep from agents",
            icon: isClosed ? <LockOpenIcon /> : <LockIcon />,
            onClick: () => set.mutate({ web: { closedToAgents: isClosed ? open() : close() } }),
          },
          hasSomething && {
            name: "Sign out",
            icon: <LogOutIcon />,
            destructive: true,
            disabled: signOut.isPending,
            onClick: () => signOut.mutate({ site }),
          },
        ]}
      />
    </Row>
  )
}
