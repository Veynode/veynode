import { type Dial, LEAST_MESSAGE, type Path, readSignal, STUN, wide } from "@veynode/link"

import { Paths } from "./paths"

type Found = [all: Path[], used?: string]
const none: Found = [[]]

/** When the answers of all addresses are in, and how often it looks after that. */
const FIRST_LOOK_MS = 2500
const LOOK_MS = 5000

/** Tries to reach a computer without the relay. A browser can do that only by WebRTC, and some have it turned off. */
const dialRtc =
  (paths: Pick<Paths, "lets" | "only" | "look" | "ended">): Dial =>
  (on, starts) => {
    const peer = new RTCPeerConnection({ iceServers: [{ urls: STUN }] })
    let channel: RTCDataChannel | undefined
    let looks: ReturnType<typeof setTimeout> | undefined
    let isClosed = false
    const look = async () => {
      const isSlow = paths.look(...(await pathsOf(peer).catch(() => none)))
      if (isClosed) return
      if (isSlow) on.again()
      else looks = setTimeout(look, LOOK_MS)
    }
    /** Addresses that came before the other end's first word. */
    const early: RTCIceCandidateInit[] = []
    const add = (candidate: RTCIceCandidateInit) => peer.addIceCandidate(candidate).catch(() => {})
    const use = (its: RTCDataChannel) => {
      channel = its
      its.binaryType = "arraybuffer"
      its.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => on.hear(new Uint8Array(data))
      its.onclose = on.closed
      its.onopen = () => {
        if ((peer.sctp?.maxMessageSize ?? 0) < LEAST_MESSAGE) return on.closed()
        looks = setTimeout(look, FIRST_LOOK_MS)
        on.open()
      }
    }
    const say = async () => {
      await peer.setLocalDescription()
      const { type, sdp } = peer.localDescription!
      on.signal({ type, sdp })
    }
    peer.onicecandidate = ({ candidate }) => {
      if (candidate?.candidate) on.signal({ candidate: candidate.candidate, mid: candidate.sdpMid ?? "0" })
    }
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "failed") on.closed()
    }
    peer.ondatachannel = (event) => use(event.channel)
    if (starts) {
      use(peer.createDataChannel("veynode"))
      say().catch(on.closed)
    }
    return {
      signal: (message) => {
        const said = readSignal(message)
        if (!said) return
        if ("candidate" in said) {
          if (!paths.lets(said.candidate)) return
          const candidate = { candidate: said.candidate, sdpMid: said.mid }
          if (peer.remoteDescription) void add(candidate)
          else early.push(candidate)
          return
        }
        const take = async () => {
          await peer.setRemoteDescription({ type: said.type, sdp: paths.only(said.sdp) })
          for (const candidate of early.splice(0)) void add(candidate)
          if (said.type === "offer") await say()
        }
        take().catch(on.closed)
      },
      send: (bytes) => channel!.send(bytes as Uint8Array<ArrayBuffer>),
      waits: () => channel?.bufferedAmount ?? 0,
      close: (end) => {
        if (!isClosed) paths.ended(end === "poor" || end === "slow")
        isClosed = true
        clearTimeout(looks)
        if (channel) channel.onclose = null
        peer.close()
      },
    }
  }

/**
 * The ways to the computer that have answered, also one that is only being asked again. Firefox does not say how long
 * each takes, and then nothing is chosen.
 */
async function pathsOf(peer: RTCPeerConnection): Promise<Found> {
  const stats: Map<string, any> = new Map(await (peer.getStats() as Promise<any>))
  const all = [...stats.values()].flatMap((one) => {
    if (one.type !== "candidate-pair" || one.state === "failed" || one.currentRoundTripTime === undefined) return []
    const { address } = stats.get(one.remoteCandidateId) ?? {}
    return address ? [{ address, ms: one.currentRoundTripTime * 1000 }] : []
  })
  const transport = [...stats.values()].find((one) => one.type === "transport")
  const used = stats.get(stats.get(transport?.selectedCandidatePairId)?.remoteCandidateId)
  // One that it was not told of has no address here.
  return [all, used && (used.address ?? "")]
}

/** For one connection. */
export function dialer(): Dial | undefined {
  if (!("RTCPeerConnection" in globalThis)) return undefined
  const paths = new Paths()
  // They go where the first one goes, which alone decides that.
  const more = {
    lets: (candidate: string) => paths.lets(candidate),
    only: (sdp: string) => paths.only(sdp),
    look: () => false,
    ended: () => {},
  }
  return wide(dialRtc(paths), dialRtc(more))
}
