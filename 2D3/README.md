# Oxygen Leak — Space G0697

A single-screen 2D HTML5 Canvas space survival game where you play as a station engineer racing to locate and seal multiple hull oxygen leaks before cabin O₂ depletes or the structural timer expires.

Built with zero external dependencies using vanilla HTML5 Canvas, CSS3, and JavaScript (including procedural Web Audio API sound effects), and fully responsive across desktops, laptops, tablets, and mobile phones (portrait and landscape).

---

## Gameplay & Mechanics

- **Oxygen Leak & Depletion**: Every unsealed breach continuously drains cabin `O₂ PRESSURE`, emits escaping gas plumes, and pulses expanding scanner rings.
- **Seal Breaches**: Approach a leak and hold the interact control (`Space` / `E` on keyboard, or `SEAL` on touch) to weld it shut. Sealing consumes 1 Sealant charge and awards points plus an O₂/time bonus.
- **Emergency Alerts**: Dropping to `28% O₂` or below triggers a pulsing critical HUD alert, red radial vignette, and audio warning chime.
- **Countdown Timer & Win/Lose States**: Seal every leak before `O₂` reaches `0%` (`OXYGEN DEPLETED`) or the countdown expires (`HULL COLLAPSE`). Use `RESTART` (`R`) at any time to retry.

## Levels

1. **Level 1 — Guided Deck (`LVL 1 · GUIDED DECK`)**
   - Starter stage with 4 hull leaks (`Cryo Bay`, `Solar Conduit`, `Cargo Hold`, `Aft Thrusters`), 6 starting sealant charges, `100%` O₂, and a `01:30` timer.
   - Includes step-by-step guided prompts in the status bar and a cyan directional waypoint arrow to introduce locating and sealing mechanics.

2. **Level 2 — Reactor Core (`LVL 2 · REACTOR CORE`)**
   - Introduces **environmental switches** and a **strict resource cap** across 5 leaks, `90%` starting O₂, and a `01:15` timer:
     - **Switch A (Amber)**: Unlocks Blast Door `A` to the NW Reactor.
     - **Switch B (Cyan)**: Unlocks Blast Door `B` to East Engineering.
     - **Switch C (Magenta)**: Cuts power to the Plasma Vent blocking the SE Coolant Core (active plasma knocks back and drains `-5% O₂` on contact).
   - **Strict Sealant Cap**: Carry at most **2 Sealant Canisters** at once, with **5 total charges** across the deck (1 starting + 4 canisters).

---

## Controls

### Desktop / Keyboard
| Input | Action |
| :--- | :--- |
| `W A S D` or `Arrow Keys` | Move Engineer (normalized 8-directional movement) |
| Hold `Space` or `E` | Weld/seal nearby leak or flip environmental switch |
| Hold `Shift` | Thruster speed boost (recharges automatically) |
| `R` | Quick restart current level |
| `Enter` | Confirm briefing / proceed / retry overlay action |

### Mobile / Touch
- **Virtual Analog Joystick** (bottom-left): Smooth 360° movement with multi-touch support.
- **SEAL / FLIP Button** (bottom-right): Context-aware hold/tap button that highlights green near leaks and amber near switches.
- **BOOST Button** (bottom-right): Hold to engage thruster boost while steering.
- **HUD Buttons**: Touch-friendly `SOUND: ON/OFF` and `RESTART` controls.

---

## Project Structure

- `index.html` — Application shell, telemetry HUD, modal overlays, and mobile touch controls.
- `style.css` — Responsive sci-fi styling supporting desktop, tablet, and mobile portrait/landscape viewports with safe-area padding.
- `game.js` — HTML5 Canvas (`960×540`) game loop, circle-vs-AABB sprite collision, level configs, offscreen static deck caching, particle & animation system, procedural Web Audio SFX, and multi-touch pointer controller.
- `README.md` — Project overview and documentation.

---

## Running Locally

Open `index.html` directly in any modern browser (Chrome, Edge, Safari, Firefox), or serve the folder over HTTP:

```bash
python -m http.server 4173
```

Then open `http://localhost:4173` in your browser. Because all assets are self-contained with relative paths, the project can also be deployed directly to any static host (GitHub Pages, Netlify, Vercel, etc.).
