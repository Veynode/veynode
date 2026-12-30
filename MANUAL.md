# Manual

What the [README](README.md) leaves out.

## Installing

The script installs Veynode and starts it. Its page opens in your browser; on Linux, open the address that it prints. Over SSH, or on a server without a desktop, it shows a page to open on any device instead, which puts the computer into your account. When it asks you something, it waits for you: type `y` and press Enter.

You can close the terminal: Veynode goes on in the background, and starts by itself when you log in.

## Commands

| Command | What it does |
| --- | --- |
| `vn` | Starts Veynode and prints its address |
| `vn open` | Opens its page in the browser |
| `vn desktop` | Opens it in a window of its own, and asks whether to add it to your apps |
| `vn status` | Says whether it runs, its address and account. `--json` for programs |
| `vn logs -f` | Follows what it writes |
| `vn chat` | Lists the chats, begins one, writes to one |
| `vn login`, `vn logout` | Puts this computer into your account, or takes it out |
| `vn stop`, `vn restart` | The terminals you have open in it go on, and with `vn restart` the agents at work too |
| `vn uninstall` | Ends it for good, and says what else there is to delete |

### Chats

```sh
vn chat new "Fix the login test" --wait      # in this folder, with the agent of your newest chat
vn chat send 4f2a "Add a test for it" --wait
vn chat show 4f2a
vn chat answer 4f2a                          # what it asks to be allowed, then: vn chat answer 4f2a 1
```

`vn chat` lists them, `stop` and `archive` end them, and the beginning of an id is enough. `vn help` has the rest.

The chats of your other computers are there too. `vn chat new "Run the tests" --on mini` begins one on another computer, in the folder that holds the same Git repository as the one you are in.

### For scripts and agents

- They end with `0` when it is done, `1` when that failed, `2` when the command is wrong, `3` when `vn status` or `vn chat` finds that Veynode does not run, and `4` when a chat waits for you.
- `vn status --json` has `running`, `version`, `page`, `account`, `gateway`, `data`, `log` and `startsByItself`. The account has the person's mail address in it.
- `vn chat new` and `send` print the chat's id. With `--wait` they end once the agent is done and print what it answered; with `--json` also how it ended.
- `-y` answers the questions of `vn login`, `vn logout` and `vn uninstall`, and `vn login --no-open` only prints the page instead of opening it.
- `VEYNODE_NO_START=1` has the install script only install it, such as in an image: `curl … | VEYNODE_NO_START=1 sh`.
- `vn start --foreground` stays in the terminal, for containers and service managers.
- A short text about all of it: [veynode.com/llms.txt](https://veynode.com/llms.txt).

## Your account

Make an account at [app.veynode.com](https://app.veynode.com). It shows a line to paste on each of your computers, which installs Veynode there if need be and puts the computer into your account. By hand that is

```bash
vn login vn_…   # with a login code from the web app
vn login        # opens a page in the browser, where you sign in and add it
vn login --host-only   # as above, only to be controlled: it can use none of your other devices
```

On a computer that is only controlled, its own page says whether your other devices reach it, and has a button for the whole app.

For your phone, press Set up beside Your phone in the list on the computer, or the phone in Settings, Account. Scan the code with its camera, and press Let in on the computer: there is nothing to type on the phone.

From then on every browser that you sign in there reaches all of your computers, and they reach one another.

What they say to each other is encrypted from end to end, with keys that only your password or a passkey opens: the gateway between them can neither read along nor let another device in. It sees when they talk and roughly how much, never what. [Check it yourself](.github/GATEWAY.md): there are the attacks we tried, and the limits. So keep the recovery code that comes with the account. `vn logout` takes a computer out again.

## A gateway of your own

A phone or a browser reaches your computer over the relay of a gateway. While much goes between the two, such as a desktop or a file, they try to reach each other straight, without the relay, and go back to it when that breaks off or their networks do not allow it. The two then know each other's address, and to find its own each asks a server of Cloudflare's (`stun.cloudflare.com`), which hears nothing else.

Two computers in one network never need the relay, and in different networks they try to reach each other straight as a phone does. When there is also a cable between them, such as Thunderbolt, they use it by themselves while there is much to say, and go on over the network when it is pulled out. Of several ways the fastest is taken, and that is measured again all the time. The settings of each computer say how it is reached now, and Direct connections there can be switched off: then all stays with the relay, or with the network it is reached by.

The gateway has the accounts, the list of your devices and the relay between them. Instead of the one at veynode.com you can run your own, on any computer that the others reach:

```bash
vn start --gateway --gateway-url https://gateway.example.com
```

It listens on 127.0.0.1:11480, for something that brings the https, such as Caddy (`reverse_proxy 127.0.0.1:11480`) or a tunnel: without https a browser gives a page no keys. Open the address in a browser and make your account there. Your computers join with the line it shows, or with `vn login --server https://gateway.example.com`.

Set `VEYNODE_ACCOUNT_OPEN_SIGNUP=0` for that command, and only the first account can be made. It sends no mail: the link to a new password is in `vn logs`. `vn start --no-gateway` ends it. A gateway also brings the web app that you type your password into, so use only one whose owner you trust.

In a container, with a proxy on the host:

```bash
docker run -d --name veynode -p 127.0.0.1:11480:11480 -v veynode:/root/.veynode \
  -e VEYNODE_ACCOUNT_HOST=0.0.0.0 -e VEYNODE_ACCOUNT_TRUST_PROXY=1 \
  node:24-slim npx -y @veynode/cli start --foreground --gateway --gateway-url https://gateway.example.com
```

`VEYNODE_ACCOUNT_TRUST_PROXY=1` believes the proxy who asks (`X-Forwarded-For`), so only a proxy may reach the port. Its data is in `/root/.veynode/node/gateway`, and what it says in `docker logs`.

## What agents can do in it

| Say | What it uses |
| --- | --- |
| "Build the page, try it, and show me how it looks" | `open_page` `use_page` `read_console` `screenshot_page` |
| "Why is this request so slow?" | `agent_browser`: network, performance, React |
| "The dev server says something odd, have a look" | `read_terminal` |
| "Let Codex review this while you go on" | `start_chat` `send_to_chat` |
| "Change that setting in the app on my Mac mini" | `computer_list` `computer_look` `computer_click` |
| "Deploy it", and it needs a token | `ask_secret`: you type it into a card, and the agent never sees it |
| "Go on with the tests at 9" | `send_later` |
| "Write me an App that shows our build times" | `add_server`: an MCP server, for all agents on this computer |
| "Archive the old chats" | `list_chats` `archive_chats` |

More agents come from the public registry of [ACP](https://agentclientprotocol.com), in the Marketplace. One that is not there needs a small bridge, which an agent can write and add with `add_agent`.

## What it changes on your computer

Veynode changes no settings of Claude Code, Codex or another agent, and adds no hooks or skills to them: an agent that you start elsewhere knows nothing of it. An agent in Veynode tells it what it does over a connection of their own. The settings of an agent are its own, so one that you ask to change them can.

What Veynode keeps is in `~/.veynode`, with your chats in `~/.veynode/node`. Besides, there is the program, where npm or the script put it, and what starts it when you log in: a file in `~/Library/LaunchAgents`, or a user unit of systemd. `VEYNODE_HOME` names another place than `~/.veynode`, and Veynode does not start by itself then.

## Updates

Veynode keeps itself at the newest version, while nobody uses it. You can turn that off for each computer in Settings. By hand, install it again and then run `vn restart`.

## Claude Code and its SDK

Claude Code also needs Anthropic's Claude Agent SDK here, which is not ours to pass on. The first time you use Claude Code in Veynode, it gets the SDK from npm (1.7 MB) and keeps it in `~/.veynode/claude-agent-sdk`; Anthropic's terms apply to it. `VEYNODE_REGISTRY` names a mirror of npm, for this and for the install script.

## The window of its own, and web pages in tabs

The first time, `vn desktop` gets Electron (121 MB, 271 MB on the disk), which also shows web pages in a tab beside a chat, such as what the agent is building. In a browser those tabs can use Chrome, Edge, Brave or Chromium instead, where one is installed: Settings, Browser.

File, New Window (⇧⌘N, or Ctrl+Shift+N) opens one more window, and "Open in new window" in the menu of a chat shows that chat in its own. A web page is in one window at a time: the other says so, and has a button that brings it there.

A `localhost` page of another computer can also open in your own browser: "Open in my browser" in the ⋯ menu of its tab. Veynode has to run on the computer you sit at. While it is open, Running has a row for it, with Stop.

## The screen of a Linux computer

It needs X11, and nothing more to install. Under Wayland it does not work: where the login screen offers a session with X11 or "Xorg", choose that one.

The engine that comes with Veynode encodes on the processor. To have the graphics card do it, build one there: `npm install -g screen-relay@0.2.0 && screen-relay install`. Veynode then takes that one.

## The size of text

On a phone the words of a chat are as large as you have text in its settings, up to one and a half times the usual size.

## Notifications

Settings, Notifications has a device tell you when an agent waits for you or is done, also while Veynode is closed there. On an iPhone or iPad, add Veynode to the Home Screen first: [step by step](https://veynode.com/web-app#add). A press on one opens its chat, or what is to be done there.

## Working on it

```bash
bun install
bun run dev:web   # the web app only, http://127.0.0.1:5330
bun run dev       # the web app and node together: start here to work with an agent
bun run check     # everything, in seconds
```

[AGENTS.md](AGENTS.md) says in one page what the layers are and where a change goes, and `bun run check` holds the code to it, with errors that say what to do instead. [RELEASES.md](RELEASES.md) is how a version gets to people.
