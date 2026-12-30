# Changelog

What changed for those who use Veynode, newest version first. What came before 0.2.14 is on [the releases page](https://github.com/Veynode/veynode/releases).

## 0.2.14

Your computers update themselves. Some new things work only once the computer they run on has 0.2.14.

### New

- iPad and Android tablets have their own layout. The list of chats slides out of the way, and pages keep their place when you turn the tablet.
- A remote desktop works by touch on a tablet: tap to click, hold for a right click, hold and move to drag, two fingers to scroll. An iPad keyboard's trackpad works as a trackpad there.
- A session can hold several chats, each with its own agent.
- "Session" under New starts an empty one, for terminals, web pages, files and Apps. You can add a chat later, also to a terminal.
- Tabs such as a terminal can go below the chat.
- A project that another computer does not have yet can be set up there with one press.
- Files and All files are now one. A file opens in a tab beside the list.
- Files and terminals have themes. With a mouse, you edit files with several cursors and Sublime Text keys. "Open in" lists the editors installed on that computer.
- `vn chat` lists, starts and writes to chats from the command line, also on your other computers.
- When an agent works in one window, the small view over the chat shows only that window. On a Mac, if it still shows the whole screen, upgrade Veynode Computer Use in Settings and allow it again.
- Files can be dragged out of a Windows or Linux (X11) remote screen, as from a Mac.
- A remote desktop shares the clipboard: text copied on one computer pastes on the other. The computer you control needs 0.2.14.
- From a Windows or Linux keyboard, the left Ctrl is ⌘ on a remote Mac. The right Ctrl stays Ctrl. You can turn this off under Shortcuts.
- With a mouse or trackpad, pinch to zoom into a remote screen.
- On a Claude subscription, a chat now notes that it may use up the 5-hour limit faster than the terminal.
- You can turn off password sign-in in Settings. You get a new recovery code instead. On a self-hosted gateway, update the gateway first.
- Terminal tabs and sessions take the title that the running program sets (#6, thank you).
- Each computer's icon shows what kind it is and its system. You can change the icon of any chat.
- Claude Code on Bedrock: when the AWS sign-in has run out, you can sign in again from the chat.
- Agents such as Cursor can now be installed.

### Fixed

- On servers with little memory, idle agents no longer use up so much of it. A chat says when its agent was probably stopped for lack of memory, and holds your queued messages.
- The connection to the gateway now uses `HTTPS_PROXY` or `HTTP_PROXY`.
- Dropping folders and adding files to a chat work correctly, also with a computer on an older version (#11, thank you).
- The chat no longer moves back down when you send a message, or loses your place when you turn a phone.
- The list of chats no longer gets stuck after a swipe or a drag.
- On iPhone, the edge swipe no longer restarts the app, and the message field stays above the bottom bar after switching apps.
- In the app on the iPhone or iPad Home Screen, links can open in Safari itself.
- A remote desktop that loses its connection no longer lets your typing and trackpad go elsewhere.
- Copying a very long chat no longer makes Veynode use a lot of memory.
- On a Linux computer that lacks libraries for Veynode's browser, you get the command that installs them.
- If Veynode was started from inside Claude Code, Claude Code in its terminals is no longer counted as run by another program.
