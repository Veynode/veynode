import { useMutation } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import type { McpServerInfo } from "@veynode/protocol"
import {
  Button,
  CodeBlock,
  DialogDescription,
  DialogHeader,
  DialogSave,
  DialogTitle,
  Input,
  Textarea,
  shake,
  toast,
} from "@veynode/ui"
import { useRef, useState } from "react"

import { AS_WRITTEN } from "../../shell/as-written"
import { usePlaces } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { Labeled } from "../../shell/Labeled"
import { Missing } from "../../shell/Missing"
import { useServerSignIn } from "../../shell/server-sign-in"
import { usePlaceOf } from "../../shell/use-place-of"
import { useDraft } from "../../shell/use-draft"
import { useShake } from "../../shell/use-shake"
import { changedPairs, keptPairs, pairsOf } from "../../shell/pairs"

/** Adds an MCP server to a computer: a program there, or an address. */
export const ServerDialog: OverlayComponent = ({ overlay, close }) => {
  const places = usePlaces()
  const { place, missing } = usePlaceOf(overlay.param)
  if (!place) return <Missing>{missing}</Missing>
  const where = places.length > 1 ? ` to ${place.isHere ? "this computer" : place.name}` : ""
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add an MCP server{where}</DialogTitle>
      </DialogHeader>
      <ServerForm place={place} onDone={close} />
    </>
  )
}

/** What a dialog about a server is of: `param` is its computer and its name. */
function useServerOf(param = "") {
  const [at = "", ...words] = param.split(" ")
  const name = words.join(" ")
  const { place, missing } = usePlaceOf(at)
  const server = place?.view.servers.find((one) => one.name === name)
  return { name, place, server, missing: place?.view.status === "online" ? `${name} is not here` : missing }
}

/** Changes one that is there. Its name stays, as chats know its Apps by it. */
export const EditServerDialog: OverlayComponent = ({ overlay, close }) => {
  const { name, place, server, missing } = useServerOf(overlay.param)
  if (!place || !server) return <Missing>{missing}</Missing>
  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit {name}</DialogTitle>
      </DialogHeader>
      <ServerForm place={place} server={server} onDone={close} />
    </>
  )
}

type ServerFormProps = {
  place: Place
  /** The one to change. */
  server?: McpServerInfo
  onDone: () => void
}

const isAddress = (target: string) => /^https?:\/\//i.test(target.trim())

function ServerForm({ place, server, onDone }: ServerFormProps) {
  const { node } = place
  const { now, change, drop } = useDraft(`server ${placeKey(place)} ${server?.name ?? ""}`, {
    name: server?.name ?? "",
    target: server?.target ?? "",
    more: keptPairs(server?.pairs ?? [], isAddress(server?.target ?? "")),
  })
  const { name, target, more } = now
  const remote = isAddress(target)

  const adding = useMutation({
    mutationFn: async (pairs: Record<string, string>) => {
      const at = target.trim()
      if (server) {
        const changed = changedPairs(pairs)
        const config = remote ? { url: at, headers: changed } : { command: at, env: changed }
        return await node.request("server/edit", { name: server.name, config })
      }
      // One of this name may be on its way out.
      await node.settle()
      const config = remote ? { url: at, headers: pairs } : { command: at, env: pairs }
      return await node.request("server/add", { name: name.trim(), config })
    },
    onSuccess: () => {
      drop()
      onDone()
    },
  })
  const busy = adding.isPending
  // What the node refuses is mostly the name: it is taken, or has something in it that a name cannot have.
  const refused = useShake(adding.error)
  const moreField = useRef<HTMLTextAreaElement>(null)
  const add = () => {
    if (!name.trim() || !target.trim() || busy) return
    const pairs = pairsOf(more)
    if (!pairs) {
      toast.error(`${remote ? "Headers" : "Variables"} cannot be read`, {
        sticker: "server",
        detail: "Write one on each line, as NAME=value",
      })
      return shake(moreField.current!)
    }
    adding.mutate(pairs)
  }
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        add()
      }}
    >
      {!server && (
        <Labeled label="Name">
          {(id) => (
            <Input
              {...AS_WRITTEN}
              ref={refused}
              id={id}
              value={name}
              onChange={(e) => change({ name: e.target.value })}
            />
          )}
        </Labeled>
      )}
      <Labeled label="Command or address">
        {(id) => (
          <Input
            {...AS_WRITTEN}
            ref={server && refused}
            id={id}
            placeholder="npx -y some-server"
            value={target}
            onChange={(e) => change({ target: e.target.value })}
          />
        )}
      </Labeled>
      <Labeled label={remote ? "Headers" : "Variables"}>
        {(id) => (
          <Textarea
            ref={moreField}
            id={id}
            placeholder={remote ? "Authorization: Bearer …" : "API_KEY=…"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={more}
            onChange={(e) => change({ more: e.target.value })}
          />
        )}
      </Labeled>
      <DialogSave busy={busy} disabled={!name.trim() || !target.trim()}>
        {server ? "Save" : "Add"}
      </DialogSave>
    </form>
  )
}

/** For a service that signs people in only to apps it knows: the person makes one there, and says here which. */
export const ServerClientDialog: OverlayComponent = ({ overlay, close }) => {
  const { name, place, server, missing } = useServerOf(overlay.param)
  const { now, change, drop } = useDraft(`client ${overlay.param}`, { id: "" })
  const { id } = now
  const [secret, setSecret] = useState("")
  const { signInAs, isPending, error } = useServerSignIn(place, {
    onSuccess: () => {
      drop()
      close()
    },
  })
  const idField = useShake(error)
  if (!place || !server) return <Missing>{missing}</Missing>
  const address = server.needsClient
  return (
    <>
      <DialogHeader>
        <DialogTitle>Sign in to {name}</DialogTitle>
        <DialogDescription>
          This service only lets in apps that it knows. Create one in its developer settings, with the redirect address
          below, and enter its client ID here.
        </DialogDescription>
      </DialogHeader>
      {address !== undefined && <CodeBlock code={address} language="txt" label="Redirect address" />}
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!id.trim() || isPending) return
          signInAs(name, { id, ...(secret.trim() && { secret }) })
        }}
      >
        <Labeled label="Client ID">
          {(fieldId) => (
            <Input
              {...AS_WRITTEN}
              ref={idField}
              id={fieldId}
              value={id}
              onChange={(e) => change({ id: e.target.value })}
            />
          )}
        </Labeled>
        <Labeled label="Client secret, if it has one">
          {(fieldId) => (
            <Input
              {...AS_WRITTEN}
              id={fieldId}
              type="password"
              autoComplete="off"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
          )}
        </Labeled>
        <Button type="submit" size="lg" busy={isPending} disabled={!id.trim()}>
          Sign in
        </Button>
      </form>
    </>
  )
}
