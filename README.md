# TEXTURE RUN — Feel Every Step

A tactile, colourful 3D endless-runner prototype built with Three.js and deployed as a static GitHub Pages site.

## Play
Once GitHub Pages deployment completes:
https://yuanjing-sudo.github.io/Texture-run/

## Controls
- **Desktop:** ← / → or A / D to change lanes; ↑ / Space to jump; ↓ to slide; Esc to pause.
- **Mobile:** Swipe left/right to change lanes, up to jump, down to slide.

## Current prototype
- Responsive Three.js scene and mobile touch controls.
- Three-lane endless-runner movement.
- Procedural surface sequence: kinetic sand, slime, bubble wrap, jelly, foam and liquid chrome.
- Footstep ripples and material-coloured particle bursts.
- Obstacles, distance, score, streak, pause and restart flows.

## Development
This is a dependency-light static page. Three.js is loaded from jsDelivr at runtime, so an internet connection is required.

## GitHub Pages
The workflow in `.github/workflows/deploy.yml` deploys the repository root to GitHub Pages whenever changes reach `main`.
