/** What a page knows of its chats while none is on it: an entry of its own, so that the first page draws without the rest. */
export { attach, type Attachment, attachPath, attachPictured, attachSelection, MOST_BYTES, sizeOf } from "./attachments"
export { filmOf } from "./film"
export { copySize } from "./picture-size"
export { appKey, withoutRepeats } from "./repeats"
export { hasSteps } from "./rows"
export {
  atRest,
  type ComingPrompt,
  cutAfter,
  emptyTimeline,
  extend,
  follow,
  goesBack,
  isAbout,
  isIn,
  lastApp,
  partOf,
  precede,
  type Timeline,
  type TimelineItem,
  type ShownItem,
  type ToolItem,
  type Whole,
  wholeOf,
  isWaiting,
  withAnswer,
  waits,
  comingApp,
  withAppsComing,
  withComing,
} from "./timeline"
export {
  hadArrived,
  haveRead,
  haveSent,
  isSamePrompt,
  nothingUnsent,
  promptOf,
  replaced,
  sendAll,
  sendingBack,
  type Unsent,
} from "./unsent"
export type { ChatApp, ChatEdit } from "../apps/bridge"
export { AppHost } from "../apps/host"
export { MOST_STORED } from "../apps/limits"
export type { Around, ReadingPlace } from "../transcript/MessageList"
