# Third-party asset register

Texture Run uses selected scanned material maps from [Poly Haven](https://polyhaven.com/).

All listed Poly Haven assets are released under **CC0 1.0** by their creators. The game bundles 2K-preferred JPEG PBR maps (diffuse/albedo, OpenGL normal, roughness) during the production build. The original asset pages remain the source of truth for provenance and licensing.

| Game material | Source asset | Asset page | Bundled maps |
|---|---|---|---|
| Sand | Sand 01 | https://polyhaven.com/a/sand_01 | Albedo, normal (GL), roughness |
| Foam | Polystyrene | https://polyhaven.com/a/polystyrene | Albedo, normal (GL), roughness |
| Carpet | Dirty Carpet | https://polyhaven.com/a/dirty_carpet | Albedo, normal (GL), roughness |
| Chrome / Confetti | Metal Plate 02 | https://polyhaven.com/a/metal_plate_02 | Albedo, normal (GL), roughness |
| Leaves | Leaves Forest Ground | https://polyhaven.com/a/leaves_forest_ground | Albedo, normal (GL), roughness |
| Snow | Snow 02 | https://polyhaven.com/a/snow_02 | Albedo, normal (GL), roughness |
| Lava crust | Volcanic Rock Tiles | https://polyhaven.com/a/volcanic_rock_tiles | Albedo, normal (GL), roughness |
| Velvet | Velour Velvet | https://polyhaven.com/a/velour_velvet | Albedo, normal (GL), roughness |
| Moss | Mud Forest | https://polyhaven.com/a/mud_forest | Albedo, normal (GL), roughness |
| Pebbles | Rocks Ground 02 | https://polyhaven.com/a/rocks_ground_02 | Albedo, normal (GL), roughness |
| Clay | Red Dirt Mud 01 | https://polyhaven.com/a/red_dirt_mud_01 | Albedo, normal (GL), roughness |
| Grass | Forest Ground 04 | https://polyhaven.com/a/forest_ground_04 | Albedo, normal (GL), roughness |

The asset preparation script resolves the current downloadable URLs through the Poly Haven public API and downloads the 1K variants. It does not hotlink image files at runtime. The game retains procedural fallbacks if the scanned library is unavailable.

## Licensing notes

- Poly Haven asset license: CC0 1.0.
- Asset source: https://polyhaven.com/license
- API documentation: https://polyhaven.com/our-api
- The source asset page should be checked again before adding or replacing an asset.
- CC0 does not grant trademark or other third-party rights that may apply to depicted branded content. These selected natural ground materials are used as generic surface textures.


## Recorded game Foley

All 20 playable surfaces use a recorded Foley take as the sound anchor, with a restrained procedural layer adding material-specific texture (grain, squish, fabric brush, glassy resonance, liquid wobble and similar non-verbal tactile detail). The procedural accents are not counted as recorded assets.

- **Kenney Impact Sounds** — CC0 1.0; the build fetches only individually enumerated, non-combat footsteps and generic material Foley recordings from a public mirror of the official pack. It validates each OGG signature and minimum file size, skips unavailable variants, enforces a minimum usable sample count, and writes a per-file manifest. It does not download or unpack the full source archive. Source: https://kenney.nl/assets/impact-sounds
- **CC0 Sounds / 40 CC0 Water Splash & Slime SFX** — CC0 sample files used for slime, jelly, honey, lava and water-like surfaces. Source: https://cc0-sounds.exi.software/sounds/40-cc0-water-splash-slime-sfx

The game also has distinct event pools for jumps, landings, slides, pickups, near-misses, power-ups, crashes, discoveries and checkpoints. Random selection avoids immediately repeating the previous sample in the same cue family; gain envelopes, subtle playback-rate variation and stereo placement reduce mechanical repetition. Missing recordings fail silently without blocking gameplay. The runtime loads the selected files locally; no third-party audio is hotlinked.

## Curated 3D environment models

The game build downloads 500+ selected, self-contained GLB models authored by **Kenney** from the Nature Kit, Platformer Kit, Castle Kit, Space Kit and Prototype Kit. The downloadable mirror provides a machine-readable catalog and embedded-texture GLBs:

- Original creator and pack pages: https://kenney.nl/assets
- Model mirror: https://github.com/Hidencod/tge-assets
- Mirror catalog: https://github.com/Hidencod/tge-assets/blob/main/catalog.json
- License: **CC0 1.0**. The mirror's LICENSE states that the models and converted GLB derivatives are CC0.
- The build retains model IDs, pack names, file sizes and source paths in \`public/assets/models/manifest.json\`.

Only positively curated environment, nature, terrain, architecture and decorative-prop categories are included. The runtime loads a few theme-matched models per chunk, caches source geometry/materials, and retains procedural scenery as a fallback.

## Expanded recorded sound library

Two official Kenney UI audio packs are fetched during CI and deployment:

| Pack | Source | License |
|---|---|---|
| Interface Sounds | https://kenney.nl/assets/interface-sounds | CC0 1.0 |
| UI Audio | https://kenney.nl/assets/ui-audio | CC0 1.0 |

The original \`License.txt\` from each downloaded archive is preserved in its asset folder. The generated \`public/assets/audio/kenney/manifest.json\` records the pack, filename, category, path and byte size. The interface subset is decoded lazily when a UI cue is played; the full sound collection is not decoded into memory at startup.

## Recorded biome ambience

Fourteen recorded ambient files are bundled from the CC0-only collection at https://github.com/BrenoBertucci/Terrarium/tree/main/assets/audio. The source repository's per-file provenance and license notes are retained at \`public/assets/audio/ambient/SOURCE_CREDITS.md\`. Each source file is identified there by its original author and source page. The game layers two locally hosted ambience beds per biome and crossfades both layers as the environment changes; missing files fail silently.
