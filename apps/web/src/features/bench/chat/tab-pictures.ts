import type { Timeline } from "@veynode/chat/log"

/**
 * The talk of the tab a picture was pressed in, by the chat: the viewer of pictures looks through the chat's, and these
 * are not in it.
 */
export const picturesInTabs = new Map<string, Timeline>()
