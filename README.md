# Stedel

Live at https://stedel.app. (The repo name and saved-data keys still say "steadier" on purpose, so nobody loses their sessions.)

Small, free apps for breathing, daily habits and training. No ads, no subscription, no account.

- `index.html`, `style.css`, `app.js`, `assets/` — the Stedel home page (brand v2.1)
- `breathe/` — Stedel Breathe: breathing (5 s in, 5 s out) and meditation timer. Works offline and can be added to the home screen.
- `routine/` — Stedel Routine: daily habit tracker (ticks and counters, streaks, days off, pauses, year stats). Rebuilt from Morning Dots; it also loads Morning Dots backup files.
- `gym/` — Stedel Gym: training log (weekly plan with A/B workouts and suggested weights, rest and hold timers, runs, HIIT circuit timer, cardio, progress charts, records, history, Strava copy). Rebuilt from Gym Week. Exercise drawings: Stedel Gym exercise hints 1.2 (61 drawings), inlined as one sprite whose colours follow the theme (`--gb`, `--ga`, `--ge`).

Appearance is one setting shared by the site and the apps (`stedel.appearance` in localStorage: Light/Dark/Device + Funky colours). First visit: Light with Funky colours.

When an app's files change, bump `V` in its `sw.js` so installed copies update.

Everything people log is saved on their own phone (localStorage). Nothing is sent anywhere.

Hosted with GitHub Pages; the `CNAME` file points the site at stedel.app. Fonts: Lato (SIL Open Font License, see `fonts/OFL.txt`).
General wellbeing, not medical advice.
