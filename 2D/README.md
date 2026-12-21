# Bubble Jumper (2D HTML5 Canvas Platformer)

**Bubble Jumper** is a single-screen 2D HTML5 Canvas platformer where you create temporary floating soap-bubble platforms in mid-air to cross dangerous gaps, ride moving sky-platforms, flip environmental switches, and reach the exit portal.

## Files

- `index.html` — Responsive game viewport, HUD, and all menu/end-state overlays
- `style.css` — Desktop & mobile styling, HUD pills, and on-screen touch controls
- `audio.js` — Zero-dependency Web Audio API sound effects synthesizer
- `levels.js` — Level 1 (*Bubble Basics*) and Level 2 (*The Challenge*) stage definitions
- `game.js` — Physics engine, AABB collision detection, bubble lifetime manager, and Canvas renderer
- `favicon.svg` — Vector bubble icon
- `netlify.toml` — Static site publish & header configuration for Netlify
- `TESTING.md` — Browser regression checklist for desktop and mobile

## Controls

| Action | Desktop Keyboard | Mobile Touch |
| --- | --- | --- |
| Move Left | `A` or `←` | `◀` button |
| Move Right | `D` or `→` | `▶` button |
| Jump | `SPACE` | `▲ Jump` button |
| Create Bubble | `E` | `🫧 Bubble` button |
| Pause / Resume | `ESC` | Pause HUD button |
| Restart Level | `R` | Restart HUD button |

## Saved Progress

Sound preference, cleared levels, and personal-best scores are saved in the current browser.

## Deploying to Netlify

This project is pure static HTML/CSS/JavaScript with no build step required (`publish = "."` in `netlify.toml`):

1. **Netlify Drop (Fastest):** Drag and drop this folder directly onto [app.netlify.com/drop](https://app.netlify.com/drop).
2. **Netlify CLI:**
   ```bash
   npx netlify-cli deploy --prod --dir=.
   ```
3. **Git Deploy:** Connect the repository in Netlify; it will automatically read `netlify.toml` and publish `.`.
