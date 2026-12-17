# Gravity Flip

A one-button puzzle platformer. Your runner never stops: it runs by itself and turns around at walls. Tap to flip gravity between floor and ceiling, and get through each hand-made room to the exit.

Play: https://zach-shirley.github.io/gravity-flip/

- 34 rooms in 4 worlds, each adding one idea: **Flip** (spikes and walls), **Locks** (switches open gates of their colour), **Lifts** (moving platforms), **Fields** (gravity fields: blue pulls up, orange pulls down, purple makes you light).
- Stars for clearing a room and for beating its two target times; best times are saved. You can skip one room you're stuck on.
- Touch: tap anywhere. Keyboard: Space, ↑ or ↓ flips, R restarts, Esc or P pauses. On a tall phone the room turns sideways so it fills the screen.
- All sound is synthesised in code with Web Audio. Music and sound can be muted from the menu or the 🔊 button.

## How rooms are proven

The game runs a fixed 60-tick-per-second simulation (`src/engine.ts`), shared by the game, a solver and the tests. `scripts/solve.ts` searches every tap timing breadth-first and records the fastest route for each room in `src/solutions.json`; `npm test` replays every recorded route and checks it reaches the exit. Star times come from the fastest route (gold is about 12% slower, silver about 50% slower).

```
npm install
npm run dev          # http://127.0.0.1:5741
npm test
npx esbuild scripts/solve.ts --bundle --platform=node --outfile=scripts/solve.cjs && node scripts/solve.cjs   # re-solve rooms
```

Rooms are 16 x 10 ASCII maps in `src/levels.ts`. Level ids never change, so saves keep matching when rooms are added.

All rights reserved; source is public to read.
