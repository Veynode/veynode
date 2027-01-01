import { queryOptions, useQuery } from "@tanstack/react-query"
import { type ComputerLook, currentGateway, GATEWAY, type MyAccount, writeLook } from "@veynode/protocol"
import { useEffect, useState } from "react"

import { node } from "../data/node"
import { accountQuery } from "./account"
import { INSTALL, INSTALL_WINDOWS } from "./InstallSteps"

/** While somebody looks here, a computer that has just joined is soon in the account. */
const LOOK_MS = 3000
/** After a while less often: veynode.com counts what is asked in a row, and begins anew after ten seconds without. */
const LATER_MS = 11_000
const SOON_MS = 3 * 60_000
/** Whoever copies the line at the last moment still has this long to paste it, and to wait for what it installs. */
const SPARE_MS = 2 * 60_000

const endOf = ({ until }: { until: number }) => until - SPARE_MS

/** Who has copied it and still waits after this long is told where to look. */
const LONG_MS = 60_000

/**
 * In quotes only where a shell would make something else of it: of a gateway's address such as http://[::1], or of a name
 * with spaces. A `vn` from before does not know --icon, and in quotes it does not look at it.
 */
const inShell = (code: string) => (/[[\]~]| --(icon|name) /.test(code) ? `'${code}'` : code)
const onUnix = (code: string) => `${INSTALL} sh -s -- ${inShell(code)}`
const onWindows = (code: string) => `$env:VEYNODE_LOGIN_CODE='${code}'; ${INSTALL_WINDOWS}`

/** For a coding agent that runs on that computer. Its shell may have no terminal: then nobody is asked anything. */
const forAgent = (code: string, email: string) => `Install Veynode on this computer and add it to my account, ${email}.

On macOS or Linux, run:
${onUnix(code)}

On Windows, run in PowerShell:
${onWindows(code)}

- It needs the network and my home folder, but no sudo or administrator.
- If it asks to add this computer to the account of ${email}, answer y. If this computer is in another account already, ask me first.
- The code in it is good once and for a few minutes. If it has run out, ask me for a new one.
- If it fails, tell me the error and help me fix it.
- At the end run "vn status" (~/.local/bin/vn if vn is not found) and tell me if it worked.`

const computersOf = (account: MyAccount | null | undefined) =>
  account?.devices.filter(({ kind }) => kind === "computer").map(({ id }) => id)

/**
 * A code is good for one computer, so it is `usedFor` those that are in the account: once there is another it takes a new
 * one. The dialog may be opened again meanwhile.
 */
const codeQuery = (account: MyAccount | null | undefined, controlled: boolean, usedFor: unknown) =>
  queryOptions({
    queryKey: ["login-code", controlled, account?.here, usedFor],
    queryFn: () => node.request(controlled ? "account/controlled_code" : "account/login_code", {}),
    enabled: !!account,
    staleTime: ({ state }) => (state.data ? endOf(state.data) - state.dataUpdatedAt : 0),
    // Not again and again when there is none to be had: then there is a button.
    refetchInterval: ({ state }) =>
      state.status !== "error" && !!state.data && Math.max(endOf(state.data) - Date.now(), 1000),
    refetchOnWindowFocus: true,
  })

/** One text to copy. */
export type Line = {
  /** Undefined: its code is not there yet, or not any more. */
  whole: string | undefined
  /** With the code shortened. */
  shown: string
}

/** With a word joiner after each hyphen, or a line could end within `-s` or `--`. Copied is the text without. */
const lineOf = (code: string | undefined, around: (code: string) => string): Line => ({
  whole: code === undefined ? undefined : around(code),
  shown: around(code?.replace(/^(vn_.{4})\S+/, "$1…") ?? "…").replace(/-(?=[\w-])/g, "-\u2060"),
})

export type Way = "unix" | "windows" | "agent"

/**
 * Adding a computer to the account: the ways, the code for them, and the waiting for it. Whoever shows this sees it
 * come. For the dialog in Settings, and for the first one on New: that wants `one`, and the line stays as it is once that
 * has joined.
 */
export function useAddComputer({ one = false } = {}) {
  const [since] = useState(Date.now)
  const [controlled, setControlled] = useState(false)
  const { data: account } = useQuery({
    ...accountQuery,
    refetchInterval: () => (Date.now() - since < SOON_MS ? LOOK_MS : LATER_MS),
  })
  const { data, error, isFetching, refetch } = useQuery(
    codeQuery(account, controlled, one ? since : computersOf(account)),
  )
  const [look, setLook] = useState<ComputerLook>({})
  const [now, setNow] = useState(Date.now)
  const [copiedAt, setCopiedAt] = useState<number>()
  const [way, setWay] = useState<Way>(() => (/Windows/.test(navigator.userAgent) ? "windows" : "unix"))
  const [wantsLine, setWantsLine] = useState(false)
  // What is from the Store asks for veynode.com, and a line says which gateway it is.
  const isInStore = !!account && currentGateway(account.gateway) === GATEWAY
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const left = data ? Math.max(Math.ceil((endOf(data) - now) / 1000), 0) : 0
  const code = left > 0 && data ? data.code + writeLook(look) : undefined
  const email = account?.email ?? ""
  return {
    way,
    setWay,
    email,
    isInStore,
    /** Otherwise it comes from the Microsoft Store: whoever signs in there has the computer in the account. */
    hasLine: way !== "windows" || !isInStore || wantsLine,
    wantsLine,
    setWantsLine,
    lines: {
      unix: lineOf(code, onUnix),
      windows: lineOf(code, onWindows),
      agent: lineOf(code, (it) => forAgent(it, email)),
    } satisfies Record<Way, Line>,
    /** There is no code to be had. */
    failure: error && code === undefined ? error.message : undefined,
    isFetching,
    retry: () => void refetch(),
    onCopied: () => setCopiedAt(Date.now()),
    /** Undefined: nothing was copied. */
    waits: copiedAt === undefined ? undefined : now - copiedAt > LONG_MS ? ("long" as const) : ("just" as const),
    options: {
      look,
      controlled,
      // The line copied before does not say it, or is of the other kind.
      setLook: (changed: ComputerLook) => {
        setLook(changed)
        setCopiedAt(undefined)
      },
      setControlled: (is: boolean) => {
        setControlled(is)
        setCopiedAt(undefined)
      },
    },
  }
}

export type AddingComputer = ReturnType<typeof useAddComputer>
