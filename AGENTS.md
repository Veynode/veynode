# Working in Veynode

One interface for the coding agents, terminals and desktops on all your computers. Bun and TypeScript, React on the web.

## Layers

Code imports from its own layer and the ones below it: never upwards, never sideways, never past a package's `exports`. `scripts/check-deps.ts` has the tables, which between workspaces allow less than this order, and its errors say what to do instead. Do not change a table or a list to get past a check: ask first.

**Workspaces**, top first. `apps/web` and `apps/node` never import each other: what both know is in `protocol`.

- `apps/web`: the web app. `apps/node`: the daemon on each computer, which runs the agents and serves their sessions.
- `apps/git`: Git, an MCP App in a package of its own on npm, which the node gets and starts as a program. Nothing imports it.
- `apps/website`: the website at veynode.com, with the web app running in it on a made-up node. Nothing imports it.
- `apps/relay-cf`: the Cloudflare Worker for a self-hosted gateway. Nothing imports it.
- `deploy/`: no workspace, but what a person copies to run a gateway of their own on Cloudflare or in Docker. `cloudflare/` and `docker/` install `@veynode/gateway`, which `scripts/build-gateway.ts` makes of `apps/relay-cf/src/index.ts` and `apps/node/src/main/gateway-program.ts`. `desktop/` is no gateway but a throwaway Ubuntu with a desktop and Veynode in it.
- `packages/chat`: a session's log → timeline → chat components, from props only.
- `packages/ui`: the design system. No data, no routing, nothing about the app.
- `packages/navigation` → `packages/keyboard`, and `packages/virtual-list`: generic, nothing about the app.
- `packages/protocol`: what web and node say to each other. Only web-standard APIs, as in the three below: they run on Bun, on Cloudflare Workers and, all but `relay`, in browsers.
- `packages/relay`: the gateway where the devices of an account meet, whatever runs it: the accounts, the list of devices, the relay.
- `packages/link` → `packages/crypto`: what a device asks of the gateway, and the encrypted connection between two of them.

**`apps/web/src`**, top first:

1. `routes/`: the one table of pages, declarations only → `overlays.ts`: the one table of dialogs.
2. `features/<name>/`: the pages and their parts. A feature may use `agents` (sessions and folders) and `bench` (the panel beside a session), and `agents` may use `bench`; no other feature uses another.
3. `shell/`: the frame, and the parts every page shares.
4. `data/`: the stores, and the only connection to the node; it draws nothing. `navigation.ts`: the page stack.

**`apps/node/src`**, top first: `main.ts` and `main/` (each command, and the gateway of one's own) → `server.ts` (the WebSocket, and what holds the parts together) and `server/` (the other computers; in `answers/` a line for each request, no logic) → `acp/` (agents and their sessions) → `mcp/` (MCP servers and their Apps) → `bench.ts` and `bench/` (its terminals, the desktop, web pages), `folders.ts` → `store/` (what is on disk), `programs.ts` (what is installed).

**`apps/git/src`**: `main.ts` → `page/` (runs in a browser), `server/` → `git.ts`.

**`packages/chat/src`**: `agent/` → `transcript/`, `apps/` → `parts/`, `composer/` → `room/`, `model.ts`. **`packages/ui/src`**: `ai/`, `composer/` → `diff/`, `face/` → `primitives/`, `sticker/`, `motion/` → `hooks/`, `lib/`. **`navigation`, `keyboard`**: `react` → the core, which knows no React.

## Where a change goes

- **A request to the node**: its schema in `packages/protocol/src/requests.ts`, then `bun run typecheck` names the next file (`Results` in `messages.ts`, the answer in the file of `apps/node/src/server/answers/` for its kind, or in `server.ts`). It raises `PROTOCOL_VERSION`; what changes a request or an event that is there, `OLDEST_PROTOCOL` too: [README](packages/protocol/README.md#messages). Pages read what the node keeps telling with the hooks of `data/node.ts`; what they ask once is a query in the `queries.ts` of their feature, or a `nodeMutation` of `data/queries.ts` (react-query).
- **A setting of the computer**: `Config` and its default in `packages/protocol/src/config.ts`, a line in `settings` of `requests.ts`, a row in `features/settings/`.
- **State**: what one component uses is its `useState`. What several share is a jotai atom beside them; one that is still there next time is a `savedAtom` of `shell/use-saved.ts`.
- **A page**: a file in `routes/` like `new.tsx`: its code loads after the first script, which every page waits for. The page itself is in `features/`. Then `bun run --cwd apps/web build` writes `routeTree.gen.ts`; never edit that by hand.
- **A dialog**: the component in its feature, a line in `overlays.ts`, opened with `openOverlay`.
- **A release**: [RELEASES.md](RELEASES.md).
- **A look**: `packages/ui/src/styles/` by `data-slot`, not the classes in a component. `packages/ui/src/index.ts` lists the parts there are: use one before writing one.

## Rules

- The build renders every page without a window, storage or user data (SSG): read those in effects or behind a check, never plainly while rendering. `bun run check` builds them.
- Navigate with `useAppNavigator()` and the stack's `Link`; no `<Outlet />`. Never put a URL together by hand: `navigator.href()`, `usePage()`. Never add a second stack, context or table that tracks pages.
- Before a page (an error or a loading one is one too: all of them reach the edges of the screen), an overlay or a menu, run ``grep '`page`' packages/navigation/RULES.md``: those lines are yours, the rest is done for you. For a field use `Input`, `Textarea` or `Composer` of `@veynode/ui`, and run the same on `packages/keyboard/RULES.md`; for a bottom bar or anything else that moves with the keyboard, read its section 3 too. Before a list that can get long, read `packages/virtual-list/RULES.md`.
- A dialog or sheet never leaps to another height: it goes there in one way, back as well as there, and what leaves does not shape it. `Dialog` and `Sheet` do so by themselves: no transition of your own, and no second way to turn pages. Before you change that, or what is in a dialog takes the place of something else, read "A dialog goes from one height" in `packages/ui/README.md`, and measure the height of each frame.
- A card in the talk that shows progress or a status is as high in every state, from its first to its last: a head, and one last line (`CardLine`: the state at the left, small buttons at the right) or none in all of them. What is more (why, steps, errors, seldom ways) is behind "Details" or the three dots. A title that wraps does so in every state; words that change with the state stay on one line. Only a permission, a question and the picture of a takeover fold up, once they are answered. A new card or state is measured at 390 and 1440 px, and `row-heights.tsx` goes with it: "As high in every state" in `packages/chat/README.md`.
- A new package only when two workspaces need it or it crosses a runtime boundary; otherwise a feature folder in the app.
- A workspace holds only what it ships: no prototypes, demo data, screenshots, one-off scripts or unused code. Mockups go in `apps/mockup` (local, not in git).
- Everything is in English: UI, comments, docs, test data, except characters a test or demo is about.

## Draw little

An agent at work changes its computer's state many times a second. What is drawn then is only what shows that.

- Of the computers read the narrowest hook of `data/node.ts` that will do. `useNode`, `usePlace` and `usePlaces` hold what seldom changes; their type leaves out what is told often (`CalmView`). One chat: `useAnySession`. One thing told often: `useOften`. A count, a mark, a yes or no, or a short list of them: `useOfNodes`, with `isSame` (`sameList`) for what is made anew each time. `useSessions` and `useLivePlaces` only where all of it is shown.
- Read it in the small part that shows it, not in the page around it.
- `place.node.view()` is for handlers, effects and what `useOfNodes` reads, never plainly while rendering: the React Compiler would keep the old one.
- Never subscribe to `nodes` in a component: the hooks tell at most once a frame, all together.
- What is covered or hidden does not draw (`useSessions(usePageShown())`). Each row or folder of a long list draws alone, for its own change.
- What follows typing and takes long, such as a filtered list, goes by `useDeferredValue`, so that the field does not wait for it. This only puts the work off: first make it less.
- A component that mounts does not read the layout (`offsetLeft`, `getComputedStyle`) unless it needs it right then: each read may lay out the whole page. Nor does it set a state from what it read, which draws it twice: begin with the last known value, and let a `ResizeObserver` tell of another.
- Work done in the background a little at a time draws once, at the end, and with each step only while the person waits for it.

## CSS that costs

Not used unless nothing cheaper does it, and then a comment beside it says why. Also for Tailwind classes, inline styles and the website.

- What moves does so by `transform`, `translate` or `opacity`, on an HTML box and not on an element in an `<svg>`. No transition or keyframes of a size, margin, padding or position beside long content, nor of `background-position`, `mask`, `filter` or `box-shadow`; no `transition: all`.
- While nothing happens, nothing moves: no endless animation on a page at rest, also none on what is only hidden.
- `:has()` styles the element it is asked of, or one found by a class or attribute of its own, never by a tag, `*`, `[data-slot]` or `[data-part]`. Better: an attribute the component sets.
- What is styled by its place has a tag or a mark of its own: `:not(:first-child)` and never `* + *`, `span:nth-child(2)` and never a bare `:nth-child(2)`, and what is within a `:nth-child()` has an attribute or class. Else the browser styles whole pages anew when anything in them comes or goes.
- A selector that begins with the state of a whole page, room or dialog (`[inert]`, `[aria-hidden]`, an attribute of `<html>`) ends in an attribute or class that few elements have, never in `*` or `[data-slot]`: when that state changes, the browser styles anew all in it that the end could be. `inert` and `visibility` are inherited and always style all of it: never as a move begins, but once it is over.
- A custom property that is written or animated each frame is `inherits: false`, or reset where the long content begins (`[data-row]`). The same for what is calculated from it.
- Frosted glass only where it is (composer, chat header, the capsules of the chat list and of Files): a new place is asked about first. No `mask` or `filter` that stays on a scroller or on each row of a list.

## Fast, and with few tokens

- Read only what the task touches; the layers above say where that is. `ARCHITECTURE.md` (local, not in git) is for a new workspace or a new folder in `src`, a README for changing that package.
- While working: `bun run test <path>` for what you changed (a bare `bun test` also finds the mockups). Once, at the end: `bun run check`, which runs everything, for some minutes on a busy computer, and prints only what failed. `bun run fmt` formats.
- Test only logic that can go wrong unseen (parsing, state, order, protocol, files, Git) and bugs you fixed: one test per behaviour, in `<module>.test.ts` beside the code. No tests for components, styles, texts, constants, types or thin wrappers; no snapshots; no sleeping, but fake timers or a condition.
- `scripts/check-css.ts`, in `bun run check`, finds `transition: all`, a broad `:has()` and `* + *` or `:nth-child()` without a mark; the other rules of the two sections above are yours to keep. `bun run speed` counts what is drawn when chats are opened and written in, takes about a minute, and runs before a release, or when you changed what is drawn there.
- To try the UI: `bun run trial play "/permission"` gives the address of a new chat in that state within seconds, in the real node and web app, with a scripted agent, and starts them when they do not run yet. `bun run trial play /` lists what there is to play; several such lines in one message play one after the other, and in the chat they can be written too. `bun run trial start` has a chat for each state at once (waiting, working, failed, a limit, long…), `start --empty` is a new computer, where you choose Trial as the agent. Web code is fresh at once; after a change of node code `bun run trial restart`, and the chats and their addresses stay. Several run side by side: add `--on <port>` with that of yours, and `bun run trial end --on <port>` when you are done. All is in a folder of its own that goes then; it costs no tokens and touches no real chat. What it lacks is a scene in `scripts/trial-agent.ts`. On a phone's width: `screenshot_page` with `width`, and to click there `agent_browser` with `set viewport 390 844`. The Mac under it is the real one: do not allow permissions there or work its screen. Never try on a real chat or write a node of made-up answers.
- Take a screenshot only when a layout changed: that page, at 390 and 1440 px.
- Several sessions may work in this folder. An error in a file you did not touch is theirs: leave it and say so.
