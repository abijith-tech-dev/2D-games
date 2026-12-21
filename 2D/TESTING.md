# Browser Regression Checklist

Run these checks against a local preview or the published site after gameplay or layout changes. Use a fresh browser profile when verifying saved preferences and progress so existing data is not overwritten.

## Viewports

| Device shape | Viewport | Expected result |
| --- | ---: | --- |
| Narrow phone | 320 × 568 | HUD and touch controls fit without horizontal scrolling |
| Portrait phone | 390 × 844 | Menus scroll as needed; game controls remain reachable |
| Landscape phone | 720 × 390 | Canvas stays 16:9 and touch controls remain visible |
| Desktop | 1280 × 800 | HUD, canvas, and overlays remain centered and usable |

## Gameplay

- Start each of the three levels and confirm the HUD shows the correct timer, lives, bubbles, and level name.
- Move, jump, create bubbles, collect gems, activate switches, ride moving platforms, and reach each exit.
- In Levels 1–3, touch the checkpoint and fall afterward; confirm one life is lost and play resumes at that checkpoint.
- Complete Level 2 and use its proceed button to enter Level 3; complete Level 3 and confirm the victory screen appears.
- Finish a run with different gem totals and confirm the medal and gem count match the run. Confirm a lower medal does not replace a higher personal best.
- Toggle Assist Mode before starting a level. Confirm it adds one life and two bubbles; turn it off and confirm the standard loadout returns.

## Touch And Accessibility

- On a touch device, hold both movement directions, release one pointer, and confirm the other remains active. Repeat for Jump and Bubble; cancel a pointer and confirm the control releases.
- Confirm all touch buttons are at least 52 CSS pixels in both dimensions and remain inside the viewport.
- Enable haptics on a supported device, then create a bubble and collect a gem. Confirm feedback occurs only while enabled; unsupported devices must continue without errors.
- Navigate menus with Tab and confirm a visible focus ring. During play, arrow keys move the player without scrolling the page; outside play, they do not activate movement.
- Enable the operating system's reduced-motion preference. Confirm menu and warning animations are minimized and decorative movement stops.
- Pause, switch tabs or windows, and return. Confirm the game stays paused until explicitly resumed.
- Use a screen reader to confirm menu, level, pause, completion, and checkpoint status changes are announced.

## Persistence

- Change sound volume and mute state, reload, and confirm both settings are restored.
- Enable haptics and Assist Mode, reload, and confirm both settings are restored.
- Clear a level, reload, and confirm its badge, best score, and best medal remain visible.
- If saved data is malformed or unavailable, confirm the game starts with default settings and progress without an error.