# Emberfall Vale

An original open-world lantern quest that plays offline in a desktop browser from
static files — no libraries, no network requests, all art and sound drawn and
synthesised in code.

An ash storm snuffed the five beacon shrines that keep the night wraiths off the
roads of Emberfall Vale. You are Wren, the valley's lantern courier. Gather ember
shards by Mirror Lake, the Sunken Choir Ruins and Whisperpine Forest, cross the
vale on foot or by wind-cart, talk to the villagers, fend off wraiths with your
lantern, and relight every beacon — from Cinderwick Village to the Ember Pass.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts        # then open http://localhost:8080
```

## Controls

- **WASD / arrows** — move (steers the wind-cart while mounted)
- **Mouse** — aim · **Click / J** — swing lantern
- **Shift** — sprint / cart boost · **Space** — dash
- **E** — talk to villagers, relight a beacon shrine
- **F** — mount / leave the wind-cart (faster on roads)
- **M / Tab** — full map with landmarks and quest route · **P** pause · **H** help

The world has a five-minute day/night cycle, changing weather (clear, golden
haze, ash-rain), a quest chain across five shrines, NPC hints, wraith combat,
a minimap and a full map. Screenshots in `screenshots/` are real renders of the
game's own `?shot=1..4` scenes.

## Handing in (make.fun)

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes
`dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Entered for make.fun's "Make the best open world game" bounty. MIT licensed —
see `LICENSE`.
