import { createElement } from "react"

import { later, WaitingDialog } from "./shell/later"

const WAITING = createElement(WaitingDialog)
const WAITING_PAGES = createElement(WaitingDialog, { pages: true })

/** The overlays there are, by their name in the address. Each draws its own `DialogTitle`. `alert`: it only
 * asks, or has one short field (packages/ui/README.md says which is what). */
export const overlays = {
  "add-agent": {
    view: later(async () => (await import("./features/settings/AddAgentDialog")).AddAgentDialog, WAITING),
  },
  "add-folder": {
    view: later(async () => (await import("./features/agents/AddFolderDialog")).AddFolderDialog, WAITING),
  },
  "agent-sign-in": {
    view: later(async () => (await import("./features/agents/AgentSignInDialog")).AgentSignInDialog, WAITING),
  },
  answer: { view: later(async () => (await import("./features/agents/AnswerDialog")).AnswerDialog, WAITING) },
  "app-microphone": {
    view: later(async () => (await import("./features/bench/AppMicrophoneDialog")).AppMicrophoneDialog, WAITING),
    alert: true,
  },
  archived: { view: later(async () => (await import("./features/agents/ArchivedDialog")).ArchivedDialog, WAITING) },
  "brave-push": {
    view: later(async () => (await import("./features/settings/BravePushDialog")).BravePushDialog, WAITING),
  },
  chat: { view: later(async () => (await import("./features/agents/SessionDialog")).SessionDialog, WAITING) },
  "chat-agent": { view: later(async () => (await import("./features/agents/AgentDialog")).AgentDialog, WAITING) },
  "clear-web-data": {
    view: later(async () => (await import("./features/settings/ClearWebDataDialog")).ClearWebDataDialog, WAITING),
    alert: true,
  },
  computer: {
    view: later(async () => (await import("./features/settings/ComputerDialog")).ComputerDialog, WAITING),
  },
  "computer-icon": {
    view: later(async () => (await import("./features/settings/ComputerIconDialog")).ComputerIconDialog, WAITING),
  },
  "computer-name": {
    view: later(async () => (await import("./features/settings/ComputerNameDialog")).ComputerNameDialog, WAITING),
    alert: true,
  },
  "continue-on": {
    view: later(async () => (await import("./features/agents/ContinueDialog")).ContinueDialog, WAITING),
  },
  "delete-account": {
    view: later(async () => (await import("./features/settings/DeleteAccountDialog")).DeleteAccountDialog, WAITING),
  },
  "archive-chat": {
    view: later(async () => (await import("./features/agents/ArchiveDialog")).ArchiveDialog, WAITING),
    alert: true,
  },
  "delete-chat": {
    view: later(async () => (await import("./features/agents/DeleteDialog")).DeleteDialog, WAITING),
    alert: true,
  },
  "desktop-clipboard": {
    view: later(async () => (await import("./features/desktop/ClipboardDialog")).ClipboardDialog, WAITING),
  },
  "desktop-guide": { view: later(async () => (await import("./features/desktop/GuideDialog")).GuideDialog, WAITING) },
  "desktop-shortcuts": {
    view: later(async () => (await import("./features/desktop/ShortcutsDialog")).ShortcutsDialog, WAITING),
  },
  "disk-about": { view: later(async () => (await import("./features/bench/disk/dialogs")).DiskAboutDialog, WAITING) },
  "disk-several": {
    view: later(async () => (await import("./features/bench/disk/dialogs")).DiskSeveralDialog, WAITING),
  },
  "disk-look": { view: later(async () => (await import("./features/bench/disk/dialogs")).DiskLookDialog, WAITING) },
  "disk-more": { view: later(async () => (await import("./features/bench/disk/MoreDialog")).DiskMoreDialog, WAITING) },
  "disk-view": { view: later(async () => (await import("./features/bench/disk/ViewDialog")).DiskViewDialog, WAITING) },
  "disk-picture": {
    view: later(async () => (await import("./features/bench/disk/DiskPicture")).DiskPictureOverlay, null),
    paged: true,
    bare: true,
  },
  "disk-go": {
    view: later(async () => (await import("./features/bench/disk/dialogs")).DiskGoDialog, WAITING),
    alert: true,
  },
  "disk-find": { view: later(async () => (await import("./features/bench/disk/dialogs")).DiskFindDialog, WAITING) },
  "disk-folder": {
    view: later(async () => (await import("./features/bench/disk/dialogs")).DiskFolderDialog, WAITING),
    alert: true,
  },
  "disk-rename": {
    view: later(async () => (await import("./features/bench/disk/dialogs")).DiskRenameDialog, WAITING),
    alert: true,
  },
  "disk-move": { view: later(async () => (await import("./features/bench/disk/MoveDialog")).DiskMoveDialog, WAITING) },
  "disk-trash": {
    view: later(async () => (await import("./features/bench/disk/TrashDialog")).DiskTrashDialog, WAITING),
  },
  "disk-send": { view: later(async () => (await import("./features/bench/disk/dialogs")).DiskSendDialog, WAITING) },
  "same-names": { view: later(async () => (await import("./features/bench/disk/dialogs")).SameNamesDialog, WAITING) },
  "file-media": {
    view: later(async () => (await import("./features/bench/file/FileMedia")).FileMediaOverlay, null),
    bare: true,
  },
  "file-picture": {
    view: later(async () => (await import("./features/bench/file/FilePicture")).FilePictureOverlay, null),
    paged: true,
    bare: true,
  },
  "connect-provider": {
    view: later(async () => (await import("./features/settings/ProviderDialogs")).ConnectDialog, WAITING),
  },
  "disconnect-provider": {
    view: later(async () => (await import("./features/settings/ProviderDialogs")).DisconnectDialog, WAITING),
    alert: true,
  },
  microphone: {
    view: later(async () => (await import("./features/settings/MicrophoneDialog")).MicrophoneDialog, WAITING),
  },
  "disk-access": {
    view: later(async () => (await import("./features/settings/DiskAccessDialog")).DiskAccessDialog, WAITING),
  },
  "edit-stops": {
    view: later(async () => (await import("./features/bench/chat/EditStopsDialog")).EditStopsDialog, WAITING),
    alert: true,
  },
  folder: { view: later(async () => (await import("./features/agents/FolderDialog")).FolderDialog, WAITING) },
  history: { view: later(async () => (await import("./features/agents/HistoryDialog")).HistoryDialog, WAITING) },
  install: { view: later(async () => (await import("./features/settings/InstallDialog")).InstallDialog, WAITING) },
  link: { view: later(async () => (await import("./features/bench/LinkMenu")).LinkDialog, WAITING) },
  "move-tab": { view: later(async () => (await import("./features/agents/MoveTabDialog")).MoveTabDialog, WAITING) },
  "move-window": {
    view: later(async () => (await import("./features/agents/MoveWindowDialog")).MoveWindowDialog, WAITING),
  },
  "on-computers": {
    view: later(async () => (await import("./features/agents/OnComputersDialog")).OnComputersDialog, WAITING),
  },
  passkey: {
    view: later(async () => (await import("./features/settings/PasskeyDialog")).PasskeyDialog, WAITING),
  },
  password: {
    view: later(async () => (await import("./features/settings/PasswordDialog")).PasswordDialog, WAITING),
  },
  "password-off": {
    view: later(async () => (await import("./features/settings/PasswordOffDialog")).PasswordOffDialog, WAITING),
  },
  phone: { view: later(async () => (await import("./features/settings/PhoneDialog")).PhoneDialog, WAITING) },
  pin: { view: later(async () => (await import("./features/chats/overview/PinDialog")).PinDialog, WAITING) },
  pinned: { view: later(async () => (await import("./features/chats/overview/PinnedDialog")).PinnedDialog, WAITING) },
  picture: {
    view: later(async () => (await import("./features/bench/chat/PictureOverlay")).PictureOverlay, null),
    paged: true,
    bare: true,
  },
  "recovery-code": {
    view: later(async () => (await import("./features/settings/RecoveryCodeDialog")).RecoveryCodeDialog, WAITING),
  },
  "remove-device": {
    view: later(async () => (await import("./features/settings/RemoveDeviceDialog")).RemoveDeviceDialog, WAITING),
    alert: true,
  },
  "remove-passkey": {
    view: later(async () => (await import("./features/settings/RemovePasskeyDialog")).RemovePasskeyDialog, WAITING),
    alert: true,
  },
  rename: {
    view: later(async () => (await import("./features/agents/RenameDialog")).RenameDialog, WAITING),
    alert: true,
  },
  report: { view: later(async () => (await import("./features/agents/ReportDialog")).ReportDialog, WAITING) },
  search: { view: later(async () => (await import("./features/agents/SearchDialog")).SearchDialog, WAITING) },
  "send-later": {
    view: later(async () => (await import("./features/bench/chat/SendLaterDialog")).SendLaterDialog, WAITING),
  },
  server: { view: later(async () => (await import("./features/settings/ServerDialog")).ServerDialog, WAITING) },
  "server-client": {
    view: later(async () => (await import("./features/settings/ServerDialog")).ServerClientDialog, WAITING),
  },
  "server-edit": {
    view: later(async () => (await import("./features/settings/ServerDialog")).EditServerDialog, WAITING),
  },
  settings: {
    view: later(async () => (await import("./features/settings/SettingsDialog")).SettingsDialog, WAITING_PAGES),
    paged: true,
  },
  shortcuts: {
    view: later(async () => (await import("./features/settings/ShortcutsDialog")).ShortcutsDialog, WAITING),
  },
  smooth: { view: later(async () => (await import("./features/settings/SmoothDialog")).SmoothDialog, WAITING) },
  "task-detail": {
    view: later(async () => (await import("./features/bench/chat/TaskOverlay")).TaskOverlay, WAITING),
  },
  steps: { view: later(async () => (await import("./features/bench/chat/StepsOverlay")).StepsOverlay, WAITING) },
  "store-app": { view: later(async () => (await import("./features/store/StoreAppDialog")).StoreAppDialog, WAITING) },
  tab: { view: later(async () => (await import("./features/bench/TabDialog")).TabDialog, WAITING) },
  "delete-task": {
    view: later(async () => (await import("./features/scheduled/DeleteTaskDialog")).DeleteTaskDialog, WAITING),
    alert: true,
  },
  task: { view: later(async () => (await import("./features/scheduled/TaskDialog")).TaskDialog, WAITING) },
  store: {
    view: later(async () => (await import("./features/store/StoreDialog")).StoreDialog, WAITING_PAGES),
    paged: true,
  },
  "store-agent": {
    view: later(async () => (await import("./features/store/StoreAgentDialog")).StoreAgentDialog, WAITING),
  },
  tabs: { view: later(async () => (await import("./features/bench/grid/TabsOverlay")).TabsOverlay, null), bare: true },
  "update-computer": {
    view: later(async () => (await import("./features/settings/UpdateComputerDialog")).UpdateComputerDialog, WAITING),
  },
  "sign-out": {
    view: later(async () => (await import("./features/settings/SignOutDialog")).SignOutDialog, WAITING),
    alert: true,
  },
  "unsent-media": {
    view: later(async () => (await import("./features/bench/chat/UnsentOverlays")).UnsentMediaOverlay, null),
    bare: true,
  },
  "unsent-text": {
    view: later(async () => (await import("./features/bench/chat/UnsentOverlays")).UnsentTextDialog, WAITING),
  },
  update: { view: later(async () => (await import("./features/settings/UpdateDialog")).UpdateDialog, WAITING) },
  "new-space-icon": {
    view: later(async () => (await import("./features/chats/NewSpaceIconDialog")).NewSpaceIconDialog, WAITING),
  },
  "session-icon": {
    view: later(async () => (await import("./features/agents/SessionIconDialog")).SessionIconDialog, WAITING),
  },
}
