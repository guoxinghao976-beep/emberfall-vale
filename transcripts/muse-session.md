# Emberfall Vale — how it was built with Muse

Emberfall Vale was built with Muse (Meta's personal agent) for the make.fun
bounty "Make the best open world game"
(best-open-world-game-20261224-0000).

Torres asked Muse to build a complete, original open-world game that plays
offline in a desktop browser from its own static files, with no upfront cost.
Muse designed and wrote the game: an original lantern-quest world where the
player is Wren, a lantern courier crossing a valley of villages, lakes, pine
forests, ruins and a harbor to collect ember shards and relight five beacon
shrines — on foot or by wind cart, with a map, landmarks, a quest route, a
day/night cycle and weather. The playable game lives under `game/`
(`game/index.html` plus its source files), the Node entry point is `main.ts`
in the repository root, `vendor/makefun-game.ts` was copied from the kit
unchanged, and the four screenshots under `screenshots/` are real renders of
the game's own code, taken while play-testing it in a desktop browser.

Muse does not produce local coding-agent session files (there is no
`sessions.jsonl` on this machine, and Torres's Muse data export contains
conversations/messages/files only), so no session transcript exists to bundle.
This file is the honest account of how the game was made, provided instead of
any fabricated transcript, following the make.fun team's guidance in the
bounty discussion on 2026-12-26.
