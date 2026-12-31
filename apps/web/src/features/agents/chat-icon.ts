import { oneOf, savedAtom } from "../../shell/use-saved"

export const CHAT_ICONS = ["Status", "Agent"] as const

/**
 * What the start of a chat's row in the sidebar shows: what it does now, or which agent it is. One that the person gave
 * an icon shows that either way. A phone's row has its agent.
 */
export const chatIconAtom = savedAtom("chat-icon", oneOf(CHAT_ICONS), true)
