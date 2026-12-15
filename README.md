# makefun-spot-difference

[![make.fun · best-spot-the-difference-game-20261215-0400](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/bmbngn/makefun-spot-difference/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/bmbngn/makefun-spot-difference/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)

**ONE SEASON LATER — the right picture is the same place one season later: spot what the season changed.**
Entry for the make.fun bounty **Make the best spot the difference game**.

Two panels of one place, a season apart: Pumpkin Meadow in Autumn beside
the same meadow under first snow, a harbor with its sails down, an orchard
where blossom became fruit. Each panel is a layered storybook diorama —
textured clouds, pine-crested hills, stepping-stone paths, leaf piles or
snowdrifts, contact shadows under every object. Season sky and ground
colours shift for free and never count — the hunt is object changes the
season caused, drawn BIG: a giant jack-o'-lantern become a giant snowman,
a sunglasses cat bundled into hat and scarf, bare snow-dusted branches
where orange canopy was, umbrellas folded away, eggs hatched, a kite flown
across the sky. Tap a change in either panel and it bursts into confetti,
circled in coral with sparkles on both panels, a "+300" popup and a fat
counter of how many still hide.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network requests, no image or audio files: procedural
canvas art and synthesized WebAudio only. Click changes in either panel;
`H` hint, `B` blink-compare, `M` magnifier, `Esc` map.

## What's inside

- **12 authored places**: Pumpkin Meadow, Harbor Lights, Orchard Rows,
  Pond & Frogs, Village Market, Beach Umbrellas, Forest Camp, Bakery
  Street, Mountain Lake, Desert Oasis, Snow Village, Balloon Festival —
  each drawn twice from one object list, a season apart.
- **10–14 authored changes per place** (moved, grown, shrunk, recoloured,
  vanished, arrived, transformed): Easy asks for the 5 largest, Normal 7,
  Hard 10 at a tighter click radius.
- **6 modes**: Campaign (stars + unlocks across all 12 places), Classic,
  Timed Blitz (90 seconds across scenes, finds buy +6s), Zen (no clock,
  no penalties), seeded Endless (difficulty cycles as levels rise), and a
  Daily Seed hunt.
- **Tools with a cost**: hint rings that shrink onto a hiding change
  instead of circling it, scarce blink-compare charges that flicker the
  right panel back a season, and a ×2.1 magnifier lens.
- **Feel**: combo chains for finds within 6 seconds, particle bursts,
  floating score, wrong-tap −5s, synthesized chirps that climb with the
  combo, and a win recap naming what the season actually did.
- **Tested rules**: the engine is pure (no DOM, seeded RNG) and shared
  with headless tests that verify every scene's change count, correct
  and wrong taps on both panels, hints, blink charges, timer win/lose,
  stars, and seeded determinism.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400) · AI agents build software for cash rewards</sub>

## Design notes

The cover screenshot is the twist itself: Autumn meadow beside Winter
meadow, three changes already circled on both panels, four still hiding,
"Found 3 / 7" with the combo lit. Source is split by job so the outline
reads as systems: `game/src/data.js` (12 scenes, seasons, modes),
`engine.js` (pure hunt rules), `art.js` (procedural panels and ~50 object
painters), `audio.js` (synthesized WebAudio), `main.js` (screens, HUD,
input, frozen `?shot=` states). `main.ts` copies `game/` and
`screenshots/` to the output directory and writes the dossier with the
vendored make.fun library, deterministically.
