# Gotcha

**Play it at [gotcha.jngl.dk](https://gotcha.jngl.dk)**

Party games for a team in the same room, with no ads and no accounts. One person makes a room, everyone else joins
from their own phone or laptop with a four-letter code, and the host picks what to play.

2–10 players. Twenty-three games:

| Game | Mode | Players | In one line |
|---|---|---|---|
| Sketch | Versus | 2–10 | Draw it, everyone types their guess |
| Chain | Together | 3–10 | Write, draw, describe, pass it on |
| Fuse | Versus | 2–10 | Type a word before it blows |
| Agents | Teams | 4–10 | Two teams, one grid, clues out loud |
| Mole | Hidden roles | 3–10 | Ask out loud, find who’s bluffing |
| Nightfall | Hidden roles | 5–10 | The screen narrates, you argue |
| Punchline | Versus | 3–10 | Funniest answer wins the vote |
| Bluff | Versus | 3–10 | Fake an answer, spot the real one |
| One word | Together | 3–10 | One clue each, matches cancel |
| Dial | Teams | 2–10 | Argue out loud, turn the dial |
| Hunt | Versus | 2–10 | A number is called, tap it first |
| Jolt | Versus | 2–10 | Wait for it, then tap |
| Pair | Versus | 2–10 | One symbol matches, find it first |
| Who’s who | Versus | 3–10 | Answer about you, guess who said it |
| Clash | Versus | 2–10 | Tap the colour, not the word |
| Split | Versus | 4–10 | Agree or not, then guess how many will |
| Sync | Versus | 3–10 | Think like the room, not like you |
| Odd one | Hidden roles | 4–10 | Everyone answers the same question. Almost. |
| Ten | Versus | 2–10 | Stop the clock at 10.00 s without looking |
| Ranked | Versus | 3–10 | Put five things in someone else’s order |
| Ballpark | Versus | 2–10 | Nobody knows. Be the least wrong. |
| Faker | Hidden roles | 4–10 | Everyone draws the word. One of you doesn’t know it. |
| Banned | Teams | 4–10 | Describe the word without the banned ones |

## How it works

- **The host** makes a room and can play too. Only the host picks a game, changes its settings and starts it.
- **Players** join at `/room/<code>`, see the same hub, read how each game plays and pick what they’d like to play.
  The host sees everyone’s picks and can ignore them.
- **The server owns the game.** Rules run on the server and each person gets only their own view, so secret words,
  roles and real answers never reach the other browsers. A reload or a Wi-Fi blip keeps your seat for 10 seconds.

## Run it

Needs Node 22.18 or newer (it runs the TypeScript server directly) and pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:5173, rooms included; phones on the same Wi-Fi can join too
```

Other commands:

```sh
pnpm test         # game rules (vitest)
pnpm typecheck    # app, server and Worker
pnpm build        # type-check, then build the app to dist/
pnpm start        # serve dist/ and the rooms from one Node process (PORT, default 8080)
pnpm dev:cf       # build, then run the Cloudflare Worker locally (wrangler dev)
pnpm run deploy   # build and deploy to Cloudflare
```

## Hosting

It runs at [gotcha.jngl.dk](https://gotcha.jngl.dk) on Cloudflare’s free plan: a Worker serves the built app, and every room is a
[Durable Object](https://developers.cloudflare.com/durable-objects/) that holds the room in memory and keeps
everyone’s WebSocket open. `wrangler.jsonc` has the config. The first deploy needs `wrangler login`.

The same room code also runs on any Node host that keeps WebSockets open (`pnpm start`).

## Layout

```
shared/            rules and protocol, used by the server and the browser
  protocol.ts      messages between browser and server, the room view
  sketch.ts        Sketch's rules
  play/<game>.ts   each other game's rules (GameRules), with tests and word lists
server/
  rooms.ts         the rooms: joining, the host, picks, renames, running a game, ticking every 250 ms
  attach.ts        rooms on a Node `ws` server (Vite dev and `pnpm start`)
  index.ts         `pnpm start`: serves dist/ and /ws
worker/index.ts    Cloudflare: the Worker and the Room Durable Object
src/               the React app
  pages/           start page and room
  screen/          the hub (Lobby), game info, rename
  sketch/          Sketch's screens
  play/<game>/     each other game's Setup and Play screens, lazy-loaded
  components/      shared pieces: game bar, setup sheet, game over
```
