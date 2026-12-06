# Gotcha: notes for coding agents

Party games for a team in one room, each person on their own phone or laptop. See README.md for what it is and the
layout. This file is what you need to change it safely.

## Commands

- `pnpm dev`: Vite on http://localhost:5173 with the rooms inside it (`/ws`). Vite restarts itself when files under
  `server/` or `shared/` change; if a page acts on old code, restart it.
- `pnpm test`, `pnpm typecheck`, `pnpm build`. Run all three before you finish a change.
- `pnpm dev:cf`: the Cloudflare Worker locally. `pnpm run deploy`: build and deploy (only when asked; plain `pnpm deploy` is a pnpm command).
- pnpm only, never npm.

## How a room works

- `server/rooms.ts` is the whole server and knows nothing about the transport: `createRooms()` returns
  `connect(socket)` and `tick()`. `server/attach.ts` runs it on Node `ws`; `worker/index.ts` runs one per room in a
  Durable Object (the browser connects to `/ws?code=ABCD`, and the code picks the object). Keep `rooms.ts` free of
  Node and Workers APIs so both keep working.
- The host is the browser holding the room’s host key (role `screen`); it may also take a player seat. Only the host
  sends `start`, `begin`, `next`, `end` and `clear-wishes`.
- Players’ picks are `wishes` in code (“picks” in copy). They clear when a game starts.
- Members keep their seat for `graceMs` (10 s) after their socket closes; games count `present` ids, not sockets.

## Adding or changing a game

- Rules go in `shared/play/<id>.ts` as a `GameRules<State, Settings, View>` (`shared/play/types.ts`): `start`, `move`
  (return `true` to broadcast, `false` to ignore, or a string error for the sender), `tick`, and `view(state, playerId)`.
  Register it in `shared/play/index.ts`, the id in `playIds`, the tile and how-to-play in `src/games.ts`.
- `view` is the only thing that leaves the server. Never put a secret (the word, a role, the real answer) in a view for
  someone who shouldn’t see it, and never import a rules file or a word list from browser code that isn’t lazy-loaded:
  settings the Setup screen needs go in a separate file (see `bluff-settings.ts`).
- Screens go in `src/play/<id>/` (`index.tsx` exports `screens: PlayScreens`), loaded through `src/play/registry.ts`.
  Prefix CSS classes with the game’s id.
- Every game needs a test next to its rules, and must fit 10 players on 1440 × 900 and on a 390 × 844 phone.

## Style

- Copy is short, plain and in sentence case, with no exclamation marks and curly quotes (’ “ ”), an × for times and
  an – in ranges (“2–10”).
- Don’t commit or push unless asked.
