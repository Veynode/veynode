<h1 align="center">
  <a href="https://veynode.com"><img src="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/desk.webp" width="100%" alt="Veynode: every computer, in your hand"></a>
</h1>

<p align="center">
  <b>All your computers in one workspace.<br>Run Claude Code, Codex, OpenCode and Antigravity on them with the plans you have, and use their desktops, terminals and files from any browser or your phone.</b>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@veynode/cli"><img src="https://img.shields.io/npm/v/@veynode/cli?style=flat-square&color=328cff" alt="Version on npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-00a562?style=flat-square" alt="Licence: AGPL-3.0"></a>
  <img src="https://img.shields.io/badge/runs_on-macOS_%7C_Linux_%7C_Windows-5d6880?style=flat-square" alt="Runs on macOS, Linux and Windows">
</p>

<p align="center">
  <a href="https://veynode.com"><b>Try it on the website</b></a> ·
  <a href="#install">Install</a> ·
  <a href="https://github.com/Veynode/veynode/blob/main/MANUAL.md">Manual</a> ·
  <a href="https://veynode.com/self-hosting">Self-host</a> ·
  <a href="https://veynode.com/llms.txt">For AI</a> ·
  <a href="https://x.com/veynode">X</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/hero-dark.webp">
    <img src="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/hero-light.webp" width="100%" alt="Veynode on a computer and on a phone, one after another: three computers in one list, the web page an agent builds, its changes in Git, a Linux desktop and an iPhone simulator, and a 3D scene in an MCP App">
  </picture>
</p>

## All your computers in one place

Your laptop, the Linux box and the Mac mini are in one list, with the chats of all of them. Open a desktop, a terminal or a folder on any of them, and drag files from one computer to another. The code and the sign-ins stay where they are.

## Take over at any time

See what an agent does while it does it: the web page it tries, the app it clicks in, the terminal beside its chat. Put your own hand on the screen or the page, and the agent keeps off until you are done.

It also works the other way round. When an agent needs you for a sign-in, a captcha or a decision, your phone can tell you and leads you right there. Press Done, and it goes on.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/takeover-dark.webp">
    <img src="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/takeover-light.webp" width="100%" alt="An agent asks for a sign-in on the phone, the person signs in there while the agent cannot see the page, and on the computer the agent goes on">
  </picture>
</p>

## The whole desktop, on your phone

Not only the chats: [the screen of your Mac, Windows or Linux computer](https://veynode.com/remote-desktop) too, in the browser of an iPhone or Android phone, with a trackpad under it and the keys a phone does not have. There is nothing to install from an app store.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/phones-dark.webp">
    <img src="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/phones-light.webp" width="100%" alt="Four phones: the chats of all computers, the web page an agent builds, a Linux desktop with a trackpad under it, and an iPhone simulator">
  </picture>
</p>

## MCP Apps, beside the chat

[MCP Apps](https://veynode.com/mcp-apps) are tools with an interface of their own, and an open standard. In Veynode they open in a tab, on the phone too, and you and your agent use the same one. Get them from the Marketplace, let an agent write one for you, or begin with ours: an [iOS simulator](https://github.com/Veynode/ios-simulator-mcp-app), [Android](https://github.com/Veynode/android-simulator-mcp-app) and [virtual machines](https://github.com/Veynode/utm-mcp).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/apps-dark.webp">
    <img src="https://raw.githubusercontent.com/Veynode/veynode/main/.github/readme/apps-light.webp" width="100%" alt="MCP Apps in Veynode: sheet music, a business plan, a shader of the sea, and on a phone a lighthouse in 3D">
  </picture>
</p>

## And the rest of your work

- **Point and say**: open `localhost` beside the chat, tap what is wrong and say what to change.
- **Git and terminals** beside every chat. The terminals go on when you close the page.
- **Agents with agents**: let Claude Code give work to Codex, or the other way round.

## Install

On a Mac or Linux:

```bash
curl -fsSL https://app.veynode.com/install.sh | sh
```

On Windows, get it from the [Microsoft Store](https://apps.microsoft.com/detail/9N4Q3KRLMJ65), or in PowerShell:

```powershell
irm https://app.veynode.com/install.ps1 | iex
```

A line starts Veynode and opens its page; what is from the Store is in the Start menu. Free, for macOS 13 or later with Apple silicon, Linux (x64 and arm64, with glibc) and Windows 11 (x64 and arm64). With npm it is `npm install -g @veynode/cli`, and then `vn`.

Or let your agent do it:

```text
Install Veynode on this computer: run `curl -fsSL https://app.veynode.com/install.sh | sh`,
or on Windows, in PowerShell, `irm https://app.veynode.com/install.ps1 | iex`.
Check with `vn status --json` that it is running (else read `vn logs`), then run `vn open`.
If `vn` is not found, use `~/.local/bin/vn`. Leave `vn login` to me.
```

## From anywhere

Make an account at [app.veynode.com](https://app.veynode.com). It shows how to add each of your computers: with a line to paste, or on Windows from the Microsoft Store. Your phone comes in by scanning a code. What your devices say to each other is encrypted from end to end: the gateway between them cannot read it ([check it yourself](https://github.com/Veynode/veynode/blob/main/.github/GATEWAY.md)).

You can also [run your own gateway](https://veynode.com/self-hosting):

| Where | How | Good to know |
| --- | --- | --- |
| Cloudflare | [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Veynode/veynode/tree/main/deploy/cloudflare) | The easiest one: no server, no domain, and it starts on the free plan |
| Docker | [`compose.yaml`](deploy/docker) with Caddy, which brings the https | For a server and a domain of yours |
| A computer that runs Veynode | `vn start --gateway --gateway-url https://gateway.example.com` | Needs something in front that brings the https |

## Questions

**What is Veynode?** An open-source app that puts your own Mac, Windows and Linux computers in one workspace. It runs the coding agents that are installed there, such as Claude Code, Codex, OpenCode and Antigravity, and shows their chats, terminals, files and whole desktops in any browser, also on a phone.

**How is it different from Claude Code Remote Control?** [Remote Control](https://code.claude.com/docs/en/remote-control) shows Claude Code sessions in Claude's own apps, and needs a claude.ai plan. Veynode shows several agents on several computers, works with API keys too, has the desktop, terminals and files of each computer, and can run through a gateway of your own. [More on that](https://veynode.com/claude-code-on-phone).

**How is it different from Orca and T3 Code?** All three are open source and run the agents you have. Orca is made for many agents in worktrees and has bots for Slack and Linear; T3 Code has apps in the app stores. Veynode also brings the whole desktop of each computer to your phone, and collects no usage data. [Side by side, with sources](https://veynode.com/compare).

**Can I host it myself?** Yes, all of it, the gateway too: [on Cloudflare, in Docker or with one command](https://veynode.com/self-hosting).

**Is it the same as veynode.app?** No. That one hosts websites for clients, and has nothing to do with this.

## More

- [Manual](https://github.com/Veynode/veynode/blob/main/MANUAL.md): the commands, what Veynode changes on your computer, updates, containers and scripts.
- [AGENTS.md](AGENTS.md): how the code is laid out, for people and for agents. `bun install`, then `bun run dev`, and `bun run check` at the end.
- Licence: [AGPL-3.0-only](LICENSE), without the name and the logo ([NOTICE](NOTICE)); [packages/keyboard](packages/keyboard) and [packages/virtual-list](packages/virtual-list) are MIT. Pull requests come under the [CLA](CLA.md), and the pictures have [their credits](.github/readme/CREDITS.txt).
