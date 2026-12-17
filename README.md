# Gravity Flip

A one-button puzzle platformer. Your runner never stops: it runs by itself and turns around at walls. Tap to flip gravity between floor and ceiling, and get through each hand-made room to the exit.

Play: https://zach-shirley.github.io/gravity-flip/

- 69 rooms in 6 worlds, each adding one idea: **Flip** (spikes and walls), **Locks** (switches open gates of their colour), **Lifts** (moving platforms), **Fields** (gravity fields: blue pulls up, orange pulls down, purple makes you light), **Portals** (step into one, come out of its partner at the same speed), **Saws** (blades that slide along rails).
- Stars for clearing a room and for beating its two target times; best times are saved. You can skip one room you're stuck on.
- Touch: tap anywhere. Keyboard: Space, ↑ or ↓ flips, R restarts, Esc or P pauses. On a tall phone the room turns sideways so it fills the screen.
- All sound is synthesised in code with Web Audio. Music and sound can be muted from the menu or the 🔊 button.

## How rooms are proven

The game runs a fixed 60-tick-per-second simulation (`src/engine.ts`), shared by the game, a solver and the tests. `scripts/solve.ts` searches every tap timing breadth-first and records the fastest route for each room in `src/solutions.json`; `npm test` replays every recorded route and checks it reaches the exit. Star times come from the fastest route (gold is about 12% slower, silver about 50% slower).

`scripts/jitter.ts` estimates difficulty: it finds a careful route (solved with every spike 2 px bigger), centres each tap in its timing window, then replays it 300 times with every tap off by up to ±3 ticks (±50 ms) and reports how often it still clears. Rooms in each world are ordered by that number (`ORDER` in `src/levels.ts`); `scripts/spikes.ts` helps tune where spikes go in a hand-drawn room, and `scripts/target.ts` finds spike sets that bring a room into a target clear-rate band.

```
npm install
npm run dev          # http://127.0.0.1:5741
npm test
npx esbuild scripts/solve.ts --bundle --platform=node --outfile=scripts/solve.cjs && node scripts/solve.cjs   # re-solve rooms
```

Rooms are 16 x 10 ASCII maps in `src/levels.ts`. Level ids never change, so saves keep matching when rooms are added.

All rights reserved; source is public to read.
