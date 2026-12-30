# Shogun Hamlet

A browser village sim and clan-war game on the real map of Japan, with Tanah Melayu across the sea. TypeScript, Vite, Canvas 2D, no runtime libraries.

**Play:** https://adibnzhn.github.io/game-shogun/

```bash
npm install
npm run dev      # play while editing
npm run build    # type-check, then bundle into dist/
npm test         # rules, saves, pathfinding, battles
```

## Where things live

| Path | What it holds |
| --- | --- |
| `src/game/types.ts` | Every shared interface |
| `src/game/data.ts` | Every balance number: goods, crops, recipes, buildings, combinations, techniques, gear, clans |
| `src/game/state.ts` | New game, New Game+, saving, loading and migrations |
| `src/game/commands.ts` | What the player can do. Each takes a state and returns a new one, or the reason it refused |
| `src/game/villageSim.ts`, `dailyLife.ts` | Work, porters, travellers, sales; then what happens each night |
| `src/game/steward.ts` | Auto: which jobs it can take over, what it builds and in what order, using the player's own commands |
| `src/game/campaign.ts`, `battleSim.ts` | Diplomacy, raids, armies; then the seeded battle simulation |
| `src/game/fieldEffects.ts`, `scouting.ts` | What weather and ground do to each kind of soldier, and the report shown before a fight |
| `src/game/heroes.ts`, `challenges.ts` | Named companions with one gift and one flaw, and the challengers and beasts who come to the gate |
| `src/game/data.ts` (`MELAYU_UNITS`, `FOLK_UNITS`, `melayu(...)`), `src/render/proceduralMelayu.ts`, `src/render/proceduralBorneo.ts` | Tanah Melayu: eleven states on a second map, with the soldiers of the Malay states, Sarawak and Sabah |
| `src/game/atlas.ts`, `tools/make-atlas.py`, `src/render/atlasData.ts` | The two campaign maps: real coasts and borders from Natural Earth (public domain), and which prefectures or states make up each province |
| `src/game/data.ts` (`LEADERS`) | The people remembered in each province, who join whoever wins it. The village, the other heroes and the challengers are invented |
| `src/render/gearArt.ts`, `proceduralPets.ts`, `proceduralCaptain.ts` | A picture for every weapon, armour and companion, used in the village, in battle and in the lists |
| `src/render/proceduralMounts.ts` | Horses, the stag and the elephant as villagers ride them about the village |
| `src/game/lesson.ts` | The opening lessons on three provinces, step by step |
| `src/game/world.ts`, `pathfinding.ts` | Terrain, plots, cached layout, A* |
| `src/render/` | Sprite atlas, code-drawn art, village, battle and campaign pictures |
| `src/audio/sfx.ts` | Sound effects and music made with Web Audio |
| `src/ui/` | Interface. `app.ts` owns the loop and applies commands |

Nothing in `src/game` touches the page, so all of it can be tested or run without a browser.

## Common changes

**Balance.** Edit `data.ts`. The tests check that every table still refers to things that exist.

**Art.** Every picture is drawn in code. To replace some of them, put a PNG and a JSON file in `src/assets/sprites`:

```json
{ "image": "mine.png", "frames": { "building.inn": { "x": 0, "y": 0, "w": 96, "h": 90, "ax": 48, "ay": 88 } } }
```

`ax, ay` is the pixel that stands on the ground. Frame names are `building.<id>`, `unit.<class>` and `portrait.<class>`. Files are read in name order and later ones win. Any frame no sheet provides is drawn in code.

**Save format.** Raise `SAVE_VERSION` in `state.ts` and add a step to `MIGRATIONS` under the old version number. It receives the raw save and returns the next version.

## Publishing

`.github/workflows/pages.yml` tests, builds and publishes the game after every push to `main`. In the repository settings, Pages must have its source set to GitHub Actions.
