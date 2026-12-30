# TEXTURE RUN — Feel Every Step

**TEXTURE RUN** is a tactile 3D endless runner built with React, TypeScript, Three.js and Vite. Race through surreal material worlds where footsteps, impacts and movement trigger distinct surface reactions.

## Live game

https://yuanjing-sudo.github.io/Texture-run/

The site is deployed from the `main` branch using GitHub Actions and GitHub Pages.

## Gameplay

- Three-lane endless running with lane switching, jumping and sliding.
- Procedural material worlds and transitions.
- Material-specific footstep interactions, particles and audio.
- Combo scoring, texture streaks, near misses and Golden Rush.
- Unlockable characters, trails, tokens, collection and challenges.
- Interactive Texture Laboratory for experimenting with materials and combinations.
- Endless procedural chasm parkour with ten challenge variations and seven visual biomes.
- Material-specific stepping-stone physics, moving and disappearing platforms, checkpoints and unlimited deterministic retries.
- Responsive desktop and mobile controls.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move left/right | A/D or arrow keys | Swipe left/right |
| Jump | Space or W/↑ | Swipe up |
| Slide | S or ↓ | Swipe down |
| Pause | Esc | Pause button |

## Local development

Requirements: Node.js 22+ and npm.

```bash
npm install
npm run dev
```

Production checks:

```bash
npm run lint
npm test
npm run build
npm run preview
```

## GitHub Pages deployment

The workflow at `.github/workflows/deploy.yml` installs dependencies, runs the TypeScript check, builds the Vite app and deploys the `dist/` directory to GitHub Pages whenever a commit reaches `main`.

Vite's `base` is configured as `/Texture-run/` to ensure scripts, styles and bundled assets resolve correctly on the project Pages URL.

## Scanned PBR asset pipeline

Selected ground materials use locally bundled 1K scanned PBR maps from Poly Haven (CC0 1.0). The build downloads diffuse, OpenGL normal and roughness maps through the Poly Haven API; the browser loads them from the deployed site rather than hotlinking the source. Procedural maps remain the immediate fallback and continue to drive materials without a suitable scanned equivalent.

Run `npm run assets:download` before `npm run build` to prepare the local asset bundle. See [ASSET_CREDITS.md](./ASSET_CREDITS.md) for the asset register and licensing notes.


## Endless parkour expedition

Texture Run is designed as an **endless survival and score-chasing game**, not a level-based game with a final stage or finish line. The run keeps generating track sections and chasm crossings until the player crashes; chasm falls preserve the run and allow unlimited retries from the same checkpoint.

The endless run director:
- Rotates through all seven chasm biomes without repeating a biome within a seven-chasm cycle.
- Uses ten crossing patterns, including precision zig-zags and mixed moving/crumbling hazard gauntlets, and avoids repeating the same pattern back-to-back.
- Seeds each generated crossing from the run seed and chasm index, so a checkpoint reload can continue the same procedural sequence.
- Gradually shortens the recovery distance between later chasms while preserving a minimum recovery window.
- Continues increasing crossing length after difficulty tier five by adding validated stepping-stone stages. Every generated jump is still checked by the reachability validator.

The game has no final level. Progress is measured by distance, score, cleared chasms, collected tokens, combos and personal bests.


## Curated professional asset library

The production workflows prepare a substantial, locally hosted asset collection instead of hotlinking media during play:

- **500+ curated 3D environment props** from Kenney's CC0 Nature, Platformer, Castle, Space and Prototype packs. The selected GLB models are downloaded from a public self-contained model mirror, validated by GLB signature and catalog size, and indexed in a generated manifest.
- **250+ local audio assets across separate roles**: 150+ CC0 UI recordings, 70+ curated gameplay Foley recordings, the liquid splash/slime set, and fourteen recorded CC0 ambience beds. These are counted separately so UI clicks are not presented as gameplay sound variety. Original source license files and manifests are preserved.
- **14 recorded CC0 ambience beds** covering forest, birds, cave, wind, rain, water, waves, fire and other environmental layers. Their source credit sheet is bundled with the game.
- Existing **Poly Haven CC0 scanned PBR materials** remain locally bundled, with procedural shader fallbacks for every surface.

\`WorldAssetLibrary\` streams only a small biome-relevant selection of GLB models per active world chunk, caches shared geometry/materials, and leaves procedural props visible until curated models finish loading. This keeps the full library available without loading hundreds of models into memory at once. If an asset is missing, the procedural world remains playable.

Audio uses two local recorded ambience layers per biome, crossfaded together when biomes change. Gameplay footsteps combine randomized recorded surface takes with restrained material-specific tactile accents; jumps, landings, slides, pickups, near-misses, power-ups, crashes and checkpoints have separate cue pools. Recent takes are avoided to reduce repetition, and the UI Foley library is loaded on demand. No third-party audio is hotlinked at runtime.

Prepare the complete asset set locally with:

\`\`\`bash
npm run assets:all
npm run lint
npm test
npm run build
\`\`\`

See [ASSET_CREDITS.md](./ASSET_CREDITS.md) for source and licensing details.
