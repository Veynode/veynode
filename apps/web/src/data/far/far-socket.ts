import type { PageSocket } from "../link"
import { call } from "./call"

/** Plays the node of another computer of the account: what a page of its own has from it, over the relay. */
export function playFar(socket: PageSocket, computerId: string, mayGoStraight = () => true): void {
  if (socket.isClosed) return
  const { end, hurry } = call(computerId, {
    mayGoStraight,
    ready: (connection, sent) => {
      // As the node reads it: from no other node, and for no page of one.
      const stream = connection.open("")
      stream.onMessage = (data) => socket.hear(data)
      // Also when the line broke.
      stream.onClose = () => end(false)
      socket.send = (data) => {
        stream.send(data)
        sent()
      }
    },
    aside: (stream) => (stream.onMessage = (data) => socket.hear(data)),
    closed: (code) => socket.lose(code),
  })
  socket.close = () => end()
  socket.giveUp = hurry
}
