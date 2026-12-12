# Mobile refinement spec — 12 December 2026

Scope for the mobile pass on PortoRIO. Settled with Rio on 12 Dec 2026, after the desktop crate work was approved ("the desktop ones done").

**Mobile** here means every screen that does **not** get the desktop crate: phones and tablets, i.e. anything outside `(min-width: 1100px) and (min-height: 560px)`. In CSS: `@media not all and (min-width: 1100px) and (min-height: 560px)`; in JS: `!crateView.matches`.

---

## Ground rules

1. **Keep the mobile format.** Do not refactor mobile toward the desktop crate: no box, no pile, no camera zoom, no footer player, no stickers, no logo rows, no floating back pill. Mobile keeps its own layout (top bar, collection, turntable, liner notes, in-page players) and only changes where this spec says so.
2. **Do not cross the line.** Desktop changes stay on desktop, mobile changes stay on mobile. Every new rule is scoped to the mobile query above (or to `!crateView.matches` in JS). After each change, check the desktop crate at 1440×900 still looks and behaves exactly as before.
3. The two shared effects this spec accepts are listed under each item ("Shared effect"). Nothing else may change on desktop.

---

## 1. Navigation: the collection becomes a bottom bar (home page only)

Today the collection strip (the sleeves: Main, Projects, Tech Stack, Studies, …) sits at the top of the home page, out of thumb reach.

- Move it into a **bar pinned to the bottom of the screen**, always within thumb reach while scrolling.
- It shows the records as **compact sleeve thumbnails** (01–05 after item 3), with the current record highlighted (crimson, like today's selection dot / `aria-current`).
- Tapping a sleeve does what tapping it does today (switches the record, scrolls to its liner notes, plays its track).
- The **top bar keeps only the PortoRio wordmark and the theme toggle** (plus the "VOL. 02" tag where it fits).
- Touch targets at least 44×44px; respect `env(safe-area-inset-bottom)`.
- The page gets enough bottom padding that the bar never covers the end of the liner notes or the footer.
- **Home page only.** Detail pages keep their own top bar with "Back to …" and get no bottom bar.
- Keyboard: arrow keys still move between sleeves (existing handler in `js/index.js`); the bar stays a `nav` with its label.

## 2. Remove 03 Tech Stack on mobile

Same decision as desktop, now for every screen.

- Remove the **03 Tech Stack** sleeve and record panel (`#skills`) from mobile.
- Mobile shows **5 records**: Main, Projects, Studies, Experience, Contact.
- A shared `#skills` link on mobile opens **01 Main** (like any unknown record link).
- **Only the record goes.** Mobile keeps its tool lists as they are: the text tool line on each project card (`.track-tech`) and the "Tech Stack" section on detail pages. No desktop logo rows, stickers or grouped Stack card on mobile.
- Since Tech Stack is now gone everywhere, the `#skills` panel markup and its JS (`initializeSkills` in `js/index.js`) can be deleted; the desktop already hides and redirects it, so desktop output does not change.

### Soundtrack: retire Grieg's "Morning" fully

- Remove the `skills` track from `js/audio-engine.js`.
- Remove it from **Music Credits**.
- Delete the audio file `assets/audio/techStack/…Morning.mp3` (and the empty folder) and its line in `assets/audio/README.md` if listed.
- **Shared effect:** Music Credits is one dialog on every screen, so the desktop list loses "Tech Stack / Morning" too. Accepted: desktop never plays it. The credits numbering becomes 01–05.

## 3. Re-number after removing 03

- Mobile reads **01–05**, like desktop: Main 01 / Side A, Projects 02 / B, Studies 03 / C, Experience 04 / D, Contact 05 / E.
- Everywhere numbers show on mobile: sleeve catalog (`PR—003`), sleeve caption (`03 / SIDE C`), record label (side, number, `PR—003 · ORIGINAL PRESSING`), the "Side C · Record 03" caption under the turntable, and the liner-notes eyebrow (`03 — The Origins`).
- Implementation: renumber the static HTML and drop the desktop-only `renumber()` swap in `js/index.js` (`numberOf` no longer needs the `crateView` check). Desktop already shows 01–05, so its output is unchanged; verify it.
- The collection heading count ("06") becomes "05".

## 4. Detail pages: information card higher up (mobile)

On mobile the information card (Project / Session / Study Information: project, category or organization, role, period, links) sits at the very end of the page.

- Move it to **below the main image, above the Overview**.
- Mobile order on a project page: hero (category, title, subtitle) → Play/Stop/Mute player → main image → **information card** → Overview → the rest.
- Experience and study pages (no main image): hero → player → **information card** → Overview → the rest.
- The card's content does not change (no grouped Stack card on mobile; that stays desktop-only).
- Prefer CSS ordering inside the mobile query (the layout is already a single column there); keep the DOM order if possible so desktop is untouched.

## 5. Mute / Unmute on every mobile player

- Add a **Mute** button next to Play/Stop on every mobile player: the home turntable controls (`#interaction-controls`) and the detail pages' player (`#detail-playback`).
- **Default: sound on** — the button reads "Mute"; pressed it reads "Unmute" and shows the pressed state in crimson (like the desktop footer's Mute).
- Uses the existing `engine.setMuted()` / `engine.muted` in `js/audio-engine.js`; `aria-pressed` reflects the state.
- **Remembered for the visit:** stays muted while moving between pages in the same visit (the engine already survives in-app navigation); a fresh visit starts with sound on. No localStorage.
- **Do not cross the line:** these player blocks dock into the desktop footer player, which already has its own Mute. The new button must be **hidden on desktop** so the footer never shows two Mute buttons. Keep `mountFooterPlayer` in `js/app.js` unchanged.

---

## Out of scope

- Any desktop change (crate, footer player, detail-page desktop layout, stickers, logo rows, Stack card).
- New content or new audio.
- Restyling mobile beyond what the items above need.

## Acceptance

- [ ] Mobile 375×812, 430×932 and tablet 768×1024: bottom bar pinned, within thumb reach, never covering content; top bar shows only wordmark + toggle.
- [ ] Mobile shows 5 records, numbered 01–05 everywhere; `#skills` opens 01 Main.
- [ ] "Morning" is gone from the player, Music Credits and assets.
- [ ] Mobile detail pages: information card below the main image (projects) / below the player (experience, studies), above the Overview.
- [ ] Every mobile player has Mute; default sound on; stays muted across pages in one visit; fresh visit unmuted.
- [ ] Desktop 1440×900, 1100×700, 1920×1080: identical to before (crate, footer player with a single Mute, detail pages), apart from Music Credits listing 5 tracks.
- [ ] Light and dark themes; no horizontal overflow; no console errors.
