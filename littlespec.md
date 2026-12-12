# Little spec — 12 December 2026

Scope for tomorrow's session on branch `v2`. Settled with Rio on 10 Dec 2026.

**Status going in:** the desktop crate (box → pile → deck → camera zoom → footer player → eject) is done and approved ("the fixes are perfect"). Everything below is **desktop only** — the crate breakpoint `(min-width: 1100px) and (min-height: 560px)`. Phones and tablets stay as they are; Rio will rework mobile later on its own branch.

---

## 1. Detail pages follow the crate (desktop)

Pages: `detail_PJ.html?project=…` (record 02 Projects: proculus, hibitty, echoes, eventsite, freshu) and `detail_exp.html?exp=…` / `?study=…` (records 05 Experience and 04 Studies). Record 06 Contact has no detail page. Today they are untouched: their own top bar, an in-content Play/Stop block, and a different footer.

### 1.1 The giant record moves to the right
- On a detail page the dim background record is anchored **off the right edge** (mirror of the home position: about 2/3 visible, same size, same dim, same 33⅓ spin while playing, same dark-theme crimson sheen).
- **Glides across** when navigating: home notes → detail page, the record slides from the left edge to the right edge; back to the notes, it slides back left. Use the View Transitions API around the existing in-app body swap (`navigate()` in `js/app.js`), with a shared `view-transition-name` on the record in both pages. Browsers without it (Firefox) simply show it already in place — no broken state.
- Reduced motion: no glide, it is just there.

### 1.2 The player follows — same footer player
- Remove the in-content `.detail-playback` block on desktop.
- The footer shows the **same compact player** as the home page: ◎ side · title, tiny spectrum, one Play/Pause toggle, Mute, ⏏ Eject, framed by the crimson corners. The motto is hidden while a record plays, exactly like home.
- ⏏ **Eject on a detail page returns to the crate**: navigate home and run the normal eject (rewind, zoom out, record flies into its sleeve, pile).
- The music keeps playing across page changes, as it does today.

### 1.3 Header and footer follow
- **No top bar.** The theme toggle floats top-right (as on home). A small **back button floats top-left**: `← Projects`, `← Experience` or `← Studies` (to `index.html#projects` etc.), styled like the toggle's quiet chrome.
- The hero title gets the full screen like the notes do; the content column sits **left of centre** (mirroring home's right-of-centre column) so the record on the right stays visible.
- The footer is the **same footer as home**: full-width background, © / motto-or-player / GitHub · LinkedIn · Music Credits.

### Implementation notes (for 1.x)
- The crate styles live in `css/index.css`, which is switched off on detail pages. Move the shared pieces (background record, footer player, floating toggle/back, full-width footer) into a shared stylesheet that every page loads (e.g. a new `css/crate.css`, or `playback.css`, which is already shared).
- The footer-player wiring (moving `.deck-panel` + Mute/Eject into the footer, the Play/Pause toggle, `footer[data-deck]`) currently lives in `createCrate` in `js/index.js`. Lift the page-independent part into `app.js` (next to `mountControls`) so detail pages get it too.
- Detail pages need the same markup the home page has for this: the `#backdrop-vinyl` element and the footer player slot.
- Bump the `?v=` cache-busting version on all three pages.

### Acceptance (1.x)
- [ ] Detail pages at ≥1100px: no top bar; floating back (top-left) and theme toggle (top-right).
- [ ] Giant record on the right, dim, spinning only while music plays; glides left↔right on navigation in Chrome; just appears in Firefox.
- [ ] Footer identical to home's, with the player in place of the motto while a record plays; no in-content player block.
- [ ] Eject from a detail page lands back at the pile with the normal eject sequence.
- [ ] Phones/tablets: detail pages unchanged (own Play/Stop block, top bar).
- [ ] Light and dark themes; no console errors.

---

## 2. Tech Stack becomes decoration (desktop)

Decision: **retire 03 Tech Stack as a record on desktop** and spread its contents across the site in two ways.

### 2.1 Remove 03 from the desktop crate
- The pile has **4 records**: Projects, Studies, Experience, Contact (+ decoys). Re-art-direct the pile positions for 4.
- The `#skills` panel is not reachable on desktop. A shared link to `#skills` on desktop falls back to the box (plain visit) — decide at build time whether to redirect to `#projects` instead.
- **Soundtrack:** retire Grieg's "Morning" from the desktop experience. Keep the track in `js/audio-engine.js` for now, because phones still have the Tech Stack page until the mobile branch; Music Credits keeps listing it while mobile uses it.
- Phones/tablets: unchanged (6 sleeves, Tech Stack page and track still there).

### 2.2 Stickers on the crate
- The tech logos become small **monochrome stickers**: slapped on the box set (front and back) and the sleeves, and a few scattered on the "floor" of the crate scene. Slightly rotated, a little worn (subtle edge wear / lower opacity).
- Monochrome via CSS mask (the SVG as `mask-image`, filled with `currentColor`), so they follow the theme; **hover tints a sticker crimson and names it** (small mono label), keyboard-focusable only if they carry information — otherwise `aria-hidden`.
- Logos available in `assets/tech/`: android studio, angular, aseprite, bootstrap, capacitor, c#, css3, html5, ionic, javascript, laravel, local storage, mysql, php, pixel art, python, rails, rpg maker, ruby, tailwind css, unity. Licences: `assets/tech/LICENSE-devicon.txt`, `LICENSE-simple-icons.txt` — check attribution needs before shipping.
- Keep it sparse: decoration must not compete with the records or the box (roughly 8–12 stickers in total, never over a sleeve's title).
- Performance: static images, no animation except the hover tint; they move with the scene (spill/pack/glide) as part of existing layers.

### 2.3 Credits in the margins
- On **02 Projects** (home notes) and on **project detail pages**, each project shows its tools as a margin column of **"instrument credits"**: small logo + name, like a liner-notes credit list. Source: the existing `.track-tech` lists (e.g. "Laravel · PHP · MySQL · Ionic Angular · Tailwind CSS · Bootstrap · Sanctum") and the detail-page data in `js/detail.js`.
- Tools without a logo file (e.g. Sanctum, Vite, PostgreSQL, Ionic Angular as one name) show name-only, or map to the nearest logo — decide per item at build time.
- Experience/Studies entries get credits only where tools are already known (no invented data).

### Acceptance (2.x)
- [ ] Desktop pile shows 4 records, art-directed, no gaps where 03 used to be.
- [ ] Desktop never plays the Tech Stack track; phones still can.
- [ ] Stickers visible on box/sleeves/floor in both themes, crimson + name on hover, no layout shift, no jank during spill/glide.
- [ ] Projects notes and project detail pages show margin credits; reading column width unchanged.
- [ ] Phones/tablets unchanged.

---

## Out of scope (tomorrow)
- Any mobile/tablet redesign (separate branch later).
- New content or new audio.

## Verify at the end
- Desktop 1440×900, 1100×700, 1920×1080; light and dark; Chrome + one non-Chromium browser for the View Transition fallback.
- Full loop: box → pile → pick → zoom → footer player → View details → back → eject from a detail page.
- Mobile 375 and tablet 768: unchanged.
