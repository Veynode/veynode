import { chatMentionOf, type Session } from "@veynode/protocol"

/** Of those not used for longer nobody knows the name. */
const MOST_CHATS = 100
const names = new WeakMap<Session, string | undefined>()

type Recent = { name: string; chat: Session }

/** Whether what is offered of them is the same: a chat is another one with each word in it. */
export const sameChats = (a: Recent[], b: Recent[]): boolean =>
  a.length === b.length &&
  a.every(({ name, chat }, i) => {
    const other = b[i]!
    return (
      name === other.name &&
      chat.agent === other.chat.agent &&
      chat.cwd === other.chat.cwd &&
      chat.noFolder === other.chat.noFolder
    )
  })

/** The newest chat under each name, in list order for ties. */
export function recentChats(sessions: Session[], sessionId: string | undefined) {
  const recent: Recent[] = []
  const byName = new Map<string, Session>()
  // Start at the fresher end so the cutoff settles quickly even in oldest-first lists.
  // Walking backwards, a tie belongs ahead of the chats we already saw.
  const backwards = sessions.length > MOST_CHATS && sessions[0]!.updatedAt < sessions[sessions.length - 1]!.updatedAt
  const ahead = (a: Session, b: Session) => (backwards ? a.updatedAt >= b.updatedAt : a.updatedAt > b.updatedAt)
  for (let i = 0; i < sessions.length; i++) {
    const chat = sessions[backwards ? sessions.length - 1 - i : i]!
    if (chat.id === sessionId || chat.archivedAt !== undefined) continue
    if (recent.length === MOST_CHATS && !ahead(chat, recent[MOST_CHATS - 1]!.chat)) continue
    if (!names.has(chat)) names.set(chat, chatMentionOf(chat))
    const name = names.get(chat)
    if (!name) continue
    const earlier = byName.get(name)
    if (earlier) {
      if (!ahead(chat, earlier)) continue
      recent.splice(
        recent.findIndex((one) => one.chat === earlier),
        1,
      )
    }
    let at = recent.length
    while (at > 0 && ahead(chat, recent[at - 1]!.chat)) at--
    recent.splice(at, 0, { name, chat })
    byName.set(name, chat)
    if (recent.length > MOST_CHATS) byName.delete(recent.pop()!.name)
  }
  return recent
}
