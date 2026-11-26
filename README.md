# Skylark Ridge — Make the Best Flight Game

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/eloyaa/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/eloyaa/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Skylark Ridge is a complete flight game in plain Canvas 2D JavaScript: a
chase view over a seeded valley, a lit glass HUD (compass, airspeed and
altitude tapes, attitude ball, throttle, fuel and damage), and three sorties
with different goals — thread the sky rings, put her down on runway 27, or
fly the storm ridge in low cloud and gusts. Throttle discipline matters:
climbs cost speed, fuel burns with the throttle, and a hard graze on the
ridge costs damage. No build step, no network, no library: every file the
game loads lives under `game/`, and every sound is a Web Audio oscillator.

## How to play

| Key | What it does |
| --- | --- |
| Arrow keys | Pitch and bank |
| W / S | Throttle up / down |
| Space | Airbrake |
| Mouse | Steer toward the pointer; wheel trims the throttle |
| 1 / 2 / 3 | Pick a sortie on the title screen |
| Enter / click | Start, or fly again after a sortie ends |
| P | Pause |
| M | Mute |
| R | Restart the sortie |

## Run it

No build step, no network: the game is plain static files.

- Open `game/index.html` in a desktop browser, or
- Run `node serve.ts` and visit http://localhost:8080 (use `node serve.ts --port <n>` for another port).

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
