# Changelog

What changed for those who use Veynode, newest version first. What came before 0.2.14 is on [the releases page](https://github.com/Veynode/veynode/releases).

## 0.2.19

Your computers update themselves. Some new things work only once the computer they run on has 0.2.19.

### New

- Pin what you use to New: chats, Apps, and the Files, Terminal and Browser of a computer. On a wide screen they are cards that you drag into your own order. On phones, Apps and tools are icons beside the pinned chats.
- Foldable phones: when the phone is half open, the list and a chat, or a chat and its tabs, have one half of the screen each, and dialogs keep off the fold. On an iPhone Duo, first turn on Device Posture and Viewport Segments in Settings > Apps > Safari > Advanced > Feature Flags.
- You can edit any text file you open in a chat, also one outside the folder of the chat.

### Changed

- When a phone changes between Wi-Fi and mobile data, Veynode connects again sooner. It then loads only the chats that have changed.
- In the lists, a chat at work shows the star of its agent.
- A video you send appears at its full size at once, as a picture does.
- Going back from a chat, the cards of the tabs and the folders of the list move more smoothly on phones.
- The buttons at the top and bottom of the screen are larger on phones.

### Fixed

- The first message of a chat stays in its place when the agent begins.
- After a pause, what was said before stays in sight above your new message.
- The text in the message field no longer jumps when the field grows by a line.

## 0.2.18

Your computers update themselves. Some new things work only once the computer they run on has 0.2.18.

### New

- Agents can run commands in a terminal beside the chat, on this computer or on another one of yours. They can also copy files between your computers and start chats there. You are asked before an agent uses another computer for the first time.
- Open a terminal or a web page of another computer beside a chat. It runs on that computer.
- A command can get a password or key that you type into a card. The agent does not see it, and it is no longer written into a file.
- On phones, the Browser tab has a trackpad, a row of keys and Paste, as the remote desktop does. You can turn the phone on its side and choose the size of the page.
- On a wide screen, New shows your computers as large screens, the Apps you pinned, and what waits for your answer. On phones, each folder is a card.
- You add your first computer on New itself, and its agents appear there.

### Changed

- On phones, the tabs beside a chat open, switch and close faster, and so does the page with all tabs as cards.
- Sending a message and going back from a chat are smoother on phones.
- Cards in a chat keep their height while their state changes, and questions have a new look.
- The button that goes to the end of a chat shows how many new messages there are.
- Search in a chat or a web page is at the top right on wide screens. In the desktop app, ⌘F or Ctrl+F searches the web page you are in.
- In the desktop app, a tab you drag out gets a window with only its own tabs. They return to the other windows when you close it.
- The preview of a session in the list is simpler, and stays in place when you close a tab in it.

### Fixed

- A message that waited for the agent goes to the top of the chat when its turn begins.
- The first message of a chat no longer comes from far below the screen in Safari.
- After a restart, a chat says only once that work in the background was ended.

## 0.2.17

Your computers update themselves. Some new things work only once the computer they run on has 0.2.17.

### New

- New and Overview are one page. On a wide screen it shows your computers above the message field.
- A message you send rises to the top of the chat, and the answer appears below it.
- Hold the pointer over a session in the list to see its background tasks and tabs, each with a preview. You can stop or close them there.
- In the Browser tab, agents can read and use frames from other sites, such as a payment or sign-in form inside a page. You are asked first, as for any other site.
- When an agent downloads a file from a page, the file is kept with the chat and the agent can go on working with it.

### Changed

- Long chats open with much less work, and going back to the list is smoother.
- Typing, large folders, search, large changes in Git and the code editor are lighter too.
- On phones, chats in tabs and the New page have the same message field as the main chat.
- On phones, sheets follow your finger all the way and glide on when you let go. Sheets and dialogs change height without a jump.

### Fixed

- In the app on the iPhone's Home Screen, closing a dialog or a page no longer jumps to the top of the list.
- On iPhone, a tap on the status bar goes to the top more reliably, and the page moves together with the keyboard.
- On phones in light mode, cards, code and switches in sheets stand out from the background again.
- File search keeps the best matches in large folders.

## 0.2.16

Your computers update themselves. Some new things work only once the computer they run on has 0.2.16.

### New

- When you edit a message you already sent, you can also put files back to how they were before it. Veynode lists the files first, and you can keep them as they are. This works in Git folders, for recent turns and files up to 1 MB. A file that was changed again since then is not overwritten.
- When an agent waits for your answer far up in a long chat, one tap takes you there.
- Each session remembers its panel, the split, the floating window, and the open folders and scroll position in its file tree.

### Changed

- If a restart ends an agent in the middle of its work, Veynode no longer sends your message again by itself. The chat says so, and you decide whether to go on.

### Fixed

- After an update, the web app could forget that you were signed in and not keep a new sign-in. This happened when the phone had stopped another Veynode tab.
- A message that waits for the agent survives a restart, and sending it again after a lost connection does not send it twice.
- Moving a chat to another computer no longer leaves a second copy there when the connection drops.
- The chat stays in place when background tasks appear or finish, and while you answer a question or read a command's output.
- Long chats, large changes in Git and resizing panels are smoother.
- On Android, the bar below the installed app follows the system's dark and light.

## 0.2.15

Your computers update themselves. Some new things work only once the computer they run on has 0.2.15.

### New

- iPhone Duo has its own layout, folded and open. Pages reach the edges, and text and buttons keep clear of the camera. Open and upright, a remote desktop has the screen above and a trackpad below.
- You can type the password of a locked Mac or Windows PC from the remote desktop. On Windows, turn it on in Settings first. The version from the Microsoft Store does not have it.
- The list of chats shows what each chat is doing, with the branch and pull request it worked on. Pull requests need GitHub's `gh` on that computer.
- Git shows the pull request of a branch and its checks. You can open one, ask the agent to fix what failed, and merge. This also uses `gh`.
- A subagent's whole run opens in a tab beside the chat, live while it works.
- Background tasks show their details and last output. Servers that an agent left running are listed too, and you can open or stop them.
- Files can open a file with an app on its computer, compress and extract, keep favorite folders, and show the Trash, where you can put things back.
- HTML files have a preview, and Mermaid diagrams are drawn in chats and Markdown.
- In the desktop app, drag a tab to another window, or let it go outside to open a new one.
- Files can be dragged into apps on a Windows or Linux remote screen, as on a Mac.
- An App can save the file it was opened with.
- An empty session is now called a space. Its chats open in tabs, and you can give it a name and icon at the start.
- Search, Overview and Settings are at the top of the sidebar, and the sidebar can be hidden completely.
- An agent's questions come one at a time, in tabs.
- A chat takes its draft and pin along to another computer.
- Computer icons can show the Mac model, and you choose shape and color separately (#12, thank you).

### Fixed

- On iPhone, the message field rises together with the keyboard.
- On phones, the file editor stays still when you tap into it, and the caret lands where you tapped.
- Sending an edited message works while something runs in the background. Veynode asks before it stops it.
- Large downloads from another computer no longer slow down chat and typing. An interrupted update continues where it stopped.
- An answer you give an agent while the connection is lost is sent once it is back.
- Dragging files out of Files works on Mac and Windows.
- The chat no longer jumps when you answer a card or a diagram appears.
- A computer stays awake for ten minutes after you used it from another device.
- Clicks respond faster in long lists and chats.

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
