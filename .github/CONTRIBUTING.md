# Contributing

Bugs, ideas and code are welcome, in English or Chinese.

- **Something is wrong, or missing:** [open an issue](https://github.com/Veynode/veynode/issues/new/choose).
- **A vulnerability:** [tell only us](https://github.com/Veynode/veynode/security/advisories/new).
- **A small fix:** send a pull request right away.
- **Anything larger, or a new look:** open an issue first, so that you do not build what we cannot take.

## Run it

You need [Bun](https://bun.sh) and Git.

```bash
git clone https://github.com/Veynode/veynode
cd veynode
bun install
bun run dev
```

Then open http://127.0.0.1:5330. This one keeps its data in `~/.veynode/node-dev`, so it leaves an installed Veynode alone. To talk to an agent you need that agent on your computer, such as Claude Code or Codex.

## Change it

[AGENTS.md](https://github.com/Veynode/veynode/blob/main/AGENTS.md) says where everything is and what the rules are, for people and for coding agents.

- While you work: `bun run test <path>` for what you changed.
- At the end: `bun run fmt`, then `bun run check`. It runs all checks and prints only what failed.
- Everything in the code is in English.

## Send it

- One pull request does one thing. Say what changes for the person who uses it, and how you tried it. If something looks different, add a picture on a phone and on a wide screen.
- Code written with an agent is fine. Read it and try it yourself first: you answer for it.
- Tick the [contributor licence agreement](https://github.com/Veynode/veynode/blob/main/CLA.md) in the pull request. You keep your copyright, and we may use what you send, under other licences too. Without the tick nothing is merged.
