import type { OverlayComponent } from "@veynode/navigation/react"
import { DialogHeader, DialogTitle } from "@veynode/ui"

import { windowBridge } from "../../data/web"
import { isMac, keysOf, SHORTCUTS, written } from "../../shell/shortcuts"

const isLinux = () => /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)

type Line = [name: string, ...keys: string[]]

/** What only the part that has the focus hears, which is where these are heard: here they are only told. */
const parts = (mac: boolean, isWindow: boolean): { title: string; lines: Line[] }[] => [
  {
    title: "Writing to an agent",
    lines: [
      ["Send", "Enter"],
      ["New line", "Shift+Enter", "Ctrl+J"],
      ["Stop", "Esc"],
      ["Stop, and send at once", "Main+Enter"],
      ["What you wrote before", "↑", "↓"],
      ["Files, commands, shell", "@", "/", "!"],
    ],
  },
  {
    title: "Tabs and chats, with the focus on one",
    lines: [
      ["Next or previous tab", "←", "→"],
      ["Close the tab", mac ? "⌫" : "Delete"],
      ["Move the tab", "Shift+Main+←", "Shift+Main+→"],
      ["Move the chat", "Shift+Main+↑", "Shift+Main+↓"],
    ],
  },
  {
    title: "Files",
    lines: [
      ["Open", "Main+↓", mac ? "Main+O" : "Enter"],
      ["The folder it is in", "Main+↑"],
      ["Back or forward", "Main+[", "Main+]"],
      ["Quick look", "Space"],
      ["Rename", mac ? "↩\uFE0E" : "F2"],
      ["Get info", "Main+I"],
      ["Duplicate", "Main+D"],
      ["Move to Trash", mac ? "Main+⌫" : "Delete"],
      ["Copy, paste, or move here", "Main+C", "Main+V", "Alt+Main+V"],
      ["Copy the path", "Alt+Main+C"],
      ["Undo or redo", "Main+Z", "Shift+Main+Z"],
      ["New folder", "Shift+Main+N"],
      ...(mac ? ([["New folder with selection", "Ctrl+Main+N"]] satisfies Line[]) : []),
      ["Open or close a folder in the list", "→", "←"],
      ["The same, with all folders in it", "Alt+→", "Alt+←"],
      ["Select all, or nothing", "Main+A", "Alt+Main+A"],
      ["Icons, list, columns, gallery", isWindow ? "Main+1–4" : "Ctrl+1–4"],
      ...(mac ? ([["Sort by name, kind, date, size", "Ctrl+Alt+Main+1", "2", "5", "6"]] satisfies Line[]) : []),
      ["Find files", "Main+F"],
      ["Go to a folder", "Shift+Main+G"],
      ["Home, Desktop, Downloads", "Shift+Main+H", "Shift+Main+D", "Alt+Main+L"],
    ],
  },
  {
    title: "Writing in a file",
    lines: [
      ["Save", "Main+S"],
      ["Find and replace", "Main+F"],
      ["Go to a line", "Ctrl+G"],
      ["Select the word, then the next one like it", "Main+D"],
      ["Select all like it", mac ? "Ctrl+Main+G" : "Alt+F3"],
      ["A cursor in each selected line", "Shift+Main+L"],
      ["One more cursor", "Main+Click"],
      [
        "One more cursor above or below",
        ...(mac
          ? ["Shift+Ctrl+↑", "Shift+Ctrl+↓"]
          : isLinux()
            ? ["Shift+Alt+↑", "Shift+Alt+↓"]
            : ["Alt+Main+↑", "Alt+Main+↓"]),
      ],
      ["Select a column", "Alt+Drag"],
      ["Move lines up or down", ...(mac ? ["Ctrl+Main+↑", "Ctrl+Main+↓"] : ["Shift+Main+↑", "Shift+Main+↓"])],
      ["Select the line", "Main+L"],
      ["Duplicate", "Shift+Main+D"],
      ["Delete the line", "Shift+Ctrl+K"],
      ["Join with the next line", "Main+J"],
      ["New line below or above", "Main+Enter", "Shift+Main+Enter"],
      ["Comment", "Main+/", "Alt+Main+/"],
      ["Further in or out", "Main+]", "Main+["],
      ["To the other bracket, or select up to it", "Ctrl+M", "Shift+Ctrl+M"],
      ["Sort lines", mac ? "F5" : "F9"],
      ["Undo the last selection", "Main+U"],
    ],
  },
  {
    title: "Terminal",
    lines: [
      ["Copy", mac ? "Main+C" : "Shift+Ctrl+C"],
      ["Paste", "Main+V"],
      ["Select all", mac ? "Main+A" : "Shift+Ctrl+A"],
    ],
  },
  { title: "Screen of another computer", lines: [["Leave it for the buttons", "Shift+Esc"]] },
  ...(isWindow
    ? [
        {
          title: "Web page",
          lines: [
            ["Reload", "Main+R"],
            ["Write an address", "Main+L"],
          ] satisfies Line[],
        },
      ]
    : []),
]

/** All shortcuts there are. A terminal and the screen of another computer have the keys for themselves. */
export const ShortcutsDialog: OverlayComponent = () => {
  const [mac, isWindow] = [isMac(), windowBridge() !== undefined]
  const everywhere = SHORTCUTS.filter(({ combo }) => isWindow || combo).map((one) => ({
    name: one.name,
    keys: [keysOf(one, mac, isWindow)],
  }))
  // The menu of the window has it: apps/node/src/main/window/seen.ts.
  if (isWindow)
    everywhere.push(
      { name: "New window", keys: [written("Shift+Main+N", mac)] },
      { name: "Close window", keys: [written("Shift+Main+W", mac)] },
    )
  // Heard in every other app, by the node: mcp/front-window.ts.
  const shot = windowBridge()?.shotKeys
  if (shot) everywhere.push({ name: "In another app: send its window to a chat", keys: [`${shot} + ${shot}`] })
  const others = parts(mac, isWindow).map(({ title, lines }) => ({
    title,
    lines: lines.map(([name, ...keys]) => ({ name, keys: keys.map((one) => written(one, mac)) })),
  }))
  return (
    <>
      <DialogHeader>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-5 text-sm">
        {[{ title: "Everywhere", lines: everywhere }, ...others].map(({ title, lines }) => (
          <section key={title}>
            <h3 className="mb-1 text-xs text-muted-foreground">{title}</h3>
            <dl className="divide-y">
              {lines.map(({ name, keys }) => (
                <div key={name} className="flex gap-4 py-2">
                  <dt className="min-w-0 flex-1">{name}</dt>
                  <dd className="flex flex-none gap-3 text-muted-foreground">
                    {keys.map((one) => (
                      <kbd key={one} className="font-sans">
                        {one}
                      </kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="text-muted-foreground">
          A terminal, a web page and the screen of another computer keep all keys while you write in them.
        </p>
      </div>
    </>
  )
}
