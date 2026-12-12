window.mountPortorioHome = () => {
  "use strict";

  const lifetime = new AbortController();
  const listen = (target, type, callback, options = {}) => target?.addEventListener(type, callback, { ...options, signal: lifetime.signal });
  const engine = window.portorioAudio;
  let disposeCollection = () => { };
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Desktop crate; keep in sync with the matching query in css/index.css.
  const crateView = window.matchMedia("(min-width: 1100px) and (min-height: 560px)");
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
  const navbar = document.getElementById("navbar");
  let navbarFrame = 0;
  const updateNavbar = () => {
    navbarFrame = 0;
    navbar?.classList.toggle("scrolled", window.scrollY > 20);
  };
  // Coalesce scroll events to at most one class check per frame.
  listen(window, "scroll", () => { navbarFrame ||= requestAnimationFrame(updateNavbar); }, { passive: true });
  lifetime.signal.addEventListener("abort", () => cancelAnimationFrame(navbarFrame));
  updateNavbar();

  class VinylController {
    constructor(surface, record) {
      this.surface = surface;
      this.record = record;
      this.rotation = engine.angle;
      this.velocity = 0;
      this.frame = 0;
      this.pointer = null;
      this.enabled = true;
      this.samples = [];
      this.visible = true;
      this.tick = this.tick.bind(this);
      surface.tabIndex = 0;
      // Spinning a record nobody can see wastes frames (notably on mobile, where the
      // liner notes sit below the deck). Pause the loop off-screen; resume on return.
      if (typeof IntersectionObserver === "function") {
        const observer = new IntersectionObserver(([entry]) => {
          this.visible = entry.isIntersecting;
          if (this.visible) this.wake();
        });
        observer.observe(surface);
        lifetime.signal.addEventListener("abort", () => observer.disconnect());
      }
      listen(surface, "pointerdown", (event) => this.startDrag(event));
      listen(surface, "pointermove", (event) => this.moveDrag(event));
      listen(surface, "pointerup", (event) => this.endDrag(event));
      listen(surface, "pointercancel", (event) => this.endDrag(event, true));
      listen(surface, "lostpointercapture", (event) => this.endDrag(event, true));
      listen(surface, "keydown", (event) => this.keyboard(event));
      listen(surface, "dragstart", (event) => event.preventDefault());
      listen(document.getElementById("stop-record"), "click", () => this.stop());
      listen(window, "blur", () => this.stop());
      listen(window, "resize", () => this.stop(), { passive: true });
      // Scrolling changes the cached center; interrupt safely instead of jumping.
      listen(window, "scroll", () => {
        if (this.pointer !== null) this.stop();
      }, { passive: true });
      listen(document, "visibilitychange", () => {
        if (document.hidden) this.stop();
      });
      listen(window, "pagehide", () => this.stop());
      listen(motionPreference, "change", () => this.stop());
    }

    render() {
      engine.angle = this.rotation;
      this.record.style.transform = `rotate(${this.rotation}deg)`;
    }

    angleAt(event) {
      const x = event.clientX - this.center.x;
      const y = event.clientY - this.center.y;
      // The angle is unstable near the spindle. Rebase when leaving this area.
      return Math.hypot(x, y) < this.deadZone ? null : Math.atan2(y, x) * 180 / Math.PI;
    }

    startDrag(event) {
      if (engine.state === "starting" || !this.enabled || this.pointer !== null || !event.isPrimary || event.button !== 0) return;
      const bounds = this.surface.getBoundingClientRect();
      this.center = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
      this.deadZone = Math.max(10, bounds.width * .055);
      // Ignore the transparent square corners of the circular hit area.
      if (Math.hypot(event.clientX - this.center.x, event.clientY - this.center.y) > bounds.width / 2) return;
      this.stop();
      event.preventDefault();
      this.surface.focus({ preventScroll: true });
      this.origin = { x: event.clientX, y: event.clientY };
      this.hasDragged = false;
      this.pointer = event.pointerId;
      this.lastAngle = this.angleAt(event);
      this.samples = [{ time: event.timeStamp, angle: this.rotation }];
      try {
        this.surface.setPointerCapture(event.pointerId);
      } catch {
        this.stop();
        this.wake();
        return;
      }
      this.surface.classList.add("is-dragging");
      engine.beginScratch();
    }

    sample(event) {
      const angle = this.angleAt(event);
      if (angle === null || this.lastAngle === null) {
        this.lastAngle = angle;
        this.samples = [{ time: event.timeStamp, angle: this.rotation }];
        return;
      }
      // Shortest signed delta; cumulative rotation itself is never wrapped.
      const delta = ((angle - this.lastAngle + 540) % 360) - 180;
      this.lastAngle = angle;
      if (this.origin && Math.hypot(event.clientX - this.origin.x, event.clientY - this.origin.y) > 6) this.hasDragged = true;
      const elapsed = Math.max(.008, (event.timeStamp - this.samples.at(-1).time) / 1000);
      engine.scratch(delta, delta / elapsed);
      this.rotation += delta;
      const previous = this.samples.at(-1);
      const beforePrevious = this.samples.at(-2);
      // A fresh scratch direction must take over immediately, including inertia.
      if (beforePrevious && delta * (previous.angle - beforePrevious.angle) < 0) {
        this.samples = [previous];
      }
      this.samples.push({ time: event.timeStamp, angle: this.rotation });
      this.samples = this.samples.filter((sample) => event.timeStamp - sample.time <= 100).slice(-20);
    }

    moveDrag(event) {
      if (event.pointerId !== this.pointer) return;
      const coalesced = event.getCoalescedEvents?.();
      for (const sample of coalesced?.length ? coalesced : [event]) this.sample(sample);
      this.render();
    }

    endDrag(event, cancelled = false) {
      if (event.pointerId !== this.pointer) return;
      if (!cancelled) this.sample(event);
      this.render();
      const first = this.samples[0];
      const last = this.samples.at(-1);
      const elapsed = last && first ? (last.time - first.time) / 1000 : 0;
      const velocity = elapsed >= .008 ? (last.angle - first.angle) / elapsed : 0;
      this.suppressClick = this.hasDragged;
      this.releasePointer();
      engine.endScratch();
      this.velocity = cancelled || motionPreference.matches ? 0 : Math.max(-1440, Math.min(1440, velocity));
      if (Math.abs(this.velocity) > 4 || engine.state === "playing") {
        this.lastFrameTime = performance.now();
        this.surface.classList.add("is-moving");
        if (!this.frame) this.frame = requestAnimationFrame(this.tick);
      }
    }

    releasePointer() {
      const pointer = this.pointer;
      this.pointer = null;
      this.surface.classList.remove("is-dragging");
      if (pointer !== null && this.surface.hasPointerCapture(pointer)) this.surface.releasePointerCapture(pointer);
    }

    tick(now) {
      this.frame = 0;
      if (!this.enabled || this.pointer !== null || document.hidden || motionPreference.matches) {
        this.stop();
        return;
      }
      if (!this.visible) {
        // Keep momentum state simple: settle immediately while hidden.
        cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.velocity = 0;
        this.surface.classList.remove("is-moving");
        return;
      }
      const dt = Math.min(Math.max((now - this.lastFrameTime) / 1000, 0), .05);
      this.lastFrameTime = now;
      const target = engine.state === "playing" ? 200 : 0;
      const friction = target ? 7 : 2.35;
      const damping = Math.exp(-friction * dt);
      this.rotation += target * dt + (this.velocity - target) * (1 - damping) / friction;
      this.velocity = target + (this.velocity - target) * damping;
      this.render();
      if (target || Math.abs(this.velocity) > 4) this.frame = requestAnimationFrame(this.tick);
      else this.stop();
    }

    wake() {
      if (this.frame || this.pointer !== null || !this.enabled || !this.visible || document.hidden || motionPreference.matches) return;
      if (engine.state !== "playing") return;
      this.lastFrameTime = performance.now();
      this.surface.classList.add("is-moving");
      this.frame = requestAnimationFrame(this.tick);
    }

    stop() {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.velocity = 0;
      this.releasePointer();
      engine.endScratch();
      this.samples = [];
      this.surface.classList.remove("is-moving");
    }

    setEnabled(enabled) {
      this.enabled = enabled;
      this.stop();
      this.surface.setAttribute("aria-disabled", String(!enabled));
      if (enabled) this.wake();
    }

    reset() {
      this.stop();
      this.render();
      this.wake();
    }

    keyboard(event) {
      if (!this.enabled || !["ArrowLeft", "ArrowRight", " ", "Escape"].includes(event.key)) return;
      event.preventDefault();
      this.stop();
      if ([" ", "Escape"].includes(event.key)) engine.stop();
      if (event.key.startsWith("Arrow")) {
        this.rotation += (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? 45 : 15);
        this.render();
        this.wake();
      }
    }
  }

  function initializeCollection() {
    const room = document.getElementById("listening-room");
    const surface = document.getElementById("record-surface");
    const record = document.getElementById("record");
    const recordMotion = document.getElementById("record-motion");
    const notes = document.getElementById("liner-notes");
    const sleeves = [...document.querySelectorAll(".sleeve[data-record]")];
    const panels = [...document.querySelectorAll(".record-panel")];
    if (!room || !surface || !record || !recordMotion || !notes || sleeves.length !== panels.length) return;

    const controller = new VinylController(surface, record);
    listen(engine, "change", () => {
      if (["stopping", "error", "loading", "starting"].includes(engine.state)) controller.stop();
      controller.wake();
    });
    listen(document, "visibilitychange", () => controller.wake());
    listen(window, "focus", () => controller.wake());
    listen(window, "resize", () => controller.wake(), { passive: true });
    listen(motionPreference, "change", () => controller.wake());
    listen(surface, "click", (event) => {
      if (controller.suppressClick) { event.preventDefault(); event.stopPropagation(); controller.suppressClick = false; }
    }, { capture: true });
    const records = new Map(sleeves.map((sleeve, index) => [sleeve.dataset.record, {
      sleeve,
      panel: panels.find((panel) => panel.id === sleeve.dataset.record),
      title: sleeve.querySelector(".sleeve-caption > span:last-child").textContent
    }]));
    // Catalogue numbers. The desktop crate has no 03 Tech Stack record, so
    // there the others close the gap (01–05); phones keep 01–06.
    const numberOf = (id) => {
      const shown = sleeves.filter((sleeve) => !(crateView.matches && sleeve.dataset.record === "skills"));
      const index = Math.max(0, shown.findIndex((sleeve) => sleeve.dataset.record === id));
      return { number: String(index + 1).padStart(2, "0"), side: String.fromCharCode(65 + index) };
    };
    function renumber() {
      const swap = (node, text) => {
        if (!node) return;
        node.dataset.original ??= node.textContent;
        node.textContent = text ?? node.dataset.original;
      };
      sleeves.forEach((sleeve) => {
        const id = sleeve.dataset.record;
        const keep = !crateView.matches || id === "skills";
        const { number, side } = numberOf(id);
        swap(sleeve.querySelector(".art-catalog"), keep ? null : `PR—0${number}`);
        swap(sleeve.querySelector(".sleeve-number"), keep ? null : `${number} / SIDE ${side}`);
        const catalog = records.get(id).panel?.querySelector(".panel-catalog");
        if (catalog) {
          catalog.dataset.original ??= catalog.textContent;
          swap(catalog, keep ? null : catalog.dataset.original.replace(/^\d+/, number));
        }
      });
    }
    const aliases = { about: "home", competitions: "experience" };
    const resolve = (hash) => {
      const id = hash.replace(/^#/, "");
      const found = records.has(id) ? id : (Object.hasOwn(aliases, id) ? aliases[id] : "home");
      // 03 Tech Stack is retired on desktop: a shared #skills link opens the box.
      return found === "skills" && crateView.matches ? "home" : found;
    };
    let active = resolve(location.hash);
    let requested = { id: active, focus: false };
    let switching = false;
    let animation = null;
    let skipTransition = false;

    let disposed = false;
    function setState(state) {
      room.dataset.state = state;
      controller.setEnabled(state === "ready");
    }

    let initialized = false;
    // `audio: false` changes the record without touching the soundtrack: the
    // desktop crate starts it only once the needle is down.
    function showRecord(id, { audio = true } = {}) {
      const entry = records.get(id);
      if (initialized) room.classList.add("animate-panels");
      // Labels, content, and accessible selection change in the same task.
      const restoreFocus = panels.some((panel) => panel.id !== id && panel.contains(document.activeElement));
      panels.forEach((panel) => { panel.hidden = panel.id !== id; });
      sleeves.forEach((sleeve) => {
        if (sleeve.dataset.record === id) sleeve.setAttribute("aria-current", "true");
        else sleeve.removeAttribute("aria-current");
      });
      document.body.dataset.record = id;
      document.getElementById("record-title").textContent = entry.title.replace(" ", "\n");
      paintNumbers(id);
      document.getElementById("playing-title").textContent = entry.title;
      document.getElementById("notes-jump").href = `#${id}`;
      surface.setAttribute("aria-label", `${entry.title} vinyl`);
      // Desktop crate: the new liner notes start at the top, hidden by their fade-in.
      if (initialized && crateView.matches) room.scrollTop = 0;
      active = id;
      if (audio) engine.select(id);
      controller.reset();
      if (restoreFocus) entry.panel.querySelector("h2").focus({ preventScroll: true });
    }

    function paintNumbers(id) {
      const { number, side } = numberOf(id);
      document.getElementById("record-side").textContent = `SIDE ${side}`;
      document.getElementById("record-number").textContent = number;
      document.getElementById("record-catalog").textContent = `PR—0${number} · ORIGINAL PRESSING`;
      document.getElementById("playing-side").textContent = `Side ${side} · Record ${number}`;
    }

    function sleevePosition(id, extracted = false) {
      const sleeve = records.get(id).sleeve;
      const artwork = sleeve.querySelector(".sleeve-art");
      // The artwork's layout box, ignoring its hover tilt: the tilted bounding
      // box pokes past the gallery edge on the first and last sleeves, which
      // used to read as "scrolled out of view" and skip the flight entirely.
      const box = sleeve.getBoundingClientRect();
      const target = { left: box.left + artwork.offsetLeft, top: box.top + artwork.offsetTop, width: artwork.offsetWidth, height: artwork.offsetHeight };
      const gallery = document.getElementById("sleeve-list").getBoundingClientRect();
      // A sleeve outside the scrollable gallery cannot receive a visible record.
      // Use a short lift/fade instead of sending it beyond the page boundary.
      if (target.left < gallery.left - 1 || target.left + target.width > gallery.right + 1) {
        return "translateY(-12px) scale(.94)";
      }
      // offset dimensions remain independent of the animation transform.
      const deck = recordMotion.offsetParent.getBoundingClientRect();
      const width = recordMotion.offsetWidth;
      const x = target.left + target.width / 2 - (deck.left + recordMotion.offsetLeft + width / 2);
      const y = target.top + target.height / 2 - (deck.top + recordMotion.offsetTop + width / 2);
      const scale = target.width / width * .88;
      const direction = x < 0 ? 1 : -1;
      return `translate(${x + (extracted ? direction * target.width * .65 : 0)}px, ${y}px) scale(${scale})`;
    }

    function revealSleeve(id) {
      const gallery = document.getElementById("sleeve-list");
      if (gallery.scrollWidth <= gallery.clientWidth) return;
      const target = records.get(id).sleeve.getBoundingClientRect();
      const bounds = gallery.getBoundingClientRect();
      gallery.scrollBy({ left: target.left - bounds.left - (bounds.width - target.width) / 2, behavior: "instant" });
    }

    async function animateRecord(keyframes, duration) {
      if (skipTransition || motionPreference.matches || document.hidden || !recordMotion.animate) return;
      animation = recordMotion.animate(keyframes, { duration, easing: "cubic-bezier(.22,.7,.25,1)", fill: "forwards" });
      try { await animation.finished; } catch { /* Cancellation still commits the requested content. */ }
      animation.cancel();
      animation = null;
    }

    function focusNotes(id) {
      const panel = records.get(id).panel;
      panel.querySelector("h2").focus({ preventScroll: true });
      panel.scrollIntoView({ block: "start", behavior: motionPreference.matches ? "instant" : "smooth" });
    }

    async function processSelection() {
      if (switching) return;
      switching = true;
      try {
        // Only the latest pending request survives. There is one physical record.
        while (!disposed && requested.id !== active) {
          skipTransition = motionPreference.matches || document.hidden;
          if (crate.on()) {
            // Desktop crate: eject and/or land instead of the sleeve-to-deck swap.
            setState("returning");
            await crate.switchTo(requested.id);
            continue;
          }
          setState("returning");
          await animateRecord([
            { transform: "none", opacity: 1 },
            { transform: "translateY(-10px) scale(1.025)", opacity: 1, offset: .2 },
            { transform: sleevePosition(active, true), opacity: 1, offset: .8 },
            { transform: sleevePosition(active), opacity: 0 }
          ], 230);
          if (disposed) return;
          const next = requested.id;
          revealSleeve(next);
          showRecord(next);
          setState("extracting");
          const extracted = sleevePosition(next, true);
          await animateRecord([
            { transform: sleevePosition(next), opacity: 0 },
            { transform: extracted, opacity: 1 }
          ], 120);
          setState("placing");
          await animateRecord([
            { transform: extracted, opacity: 1 },
            { transform: "translateY(-5px) scale(1.02)", opacity: 1, offset: .8 },
            { transform: "none", opacity: 1 }
          ], 260);
        }
      } catch {
        // Core navigation also works if a browser cannot animate a record.
        showRecord(requested.id);
      } finally {
        animation?.cancel();
        animation = null;
        if (disposed) return;
        switching = false;
        setState("ready");
        const atCrate = crate.on() && active === "home";
        document.getElementById("selection-status").textContent = atCrate ? "Back at the crate. Pick a record to play." : `${records.get(active).title} selected. Liner notes are ready.`;
        if (crate.on()) crate.focus(active);
        else if (requested.focus) focusNotes(active);
      }
    }

    function select(id, { focus = false, history = true } = {}) {
      if (!records.has(id)) return;
      if (history && location.hash !== `#${id}`) {
        // Hash routes work on static hosting and preserve browser Back/Forward.
        try { window.history.pushState(null, "", `#${id}`); } catch { location.hash = id; }
      }
      requested = { id, focus };
      if (active === id && !switching) {
        if (focus) focusNotes(id);
        return;
      }
      void processSelection();
    }

    listen(document, "click", (event) => {
      const anchor = event.target.closest('a[href^="#"]');
      if (!anchor || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const hash = anchor.getAttribute("href").slice(1);
      if (!records.has(hash) && !Object.hasOwn(aliases, hash)) return;
      event.preventDefault();
      // Desktop crate: one record on the turntable at a time.
      if (crate.on() && anchor.classList.contains("sleeve") && (active !== "home" || switching)) {
        crate.nudgeEject();
        return;
      }
      select(resolve(hash), { focus: !anchor.classList.contains("sleeve") });
    });
    listen(document.getElementById("sleeve-list"), "keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      // Only the sleeves on show (the desktop crate hides 01 and 03).
      const shown = sleeves.filter((sleeve) => sleeve.getClientRects().length);
      const index = shown.indexOf(event.target.closest(".sleeve"));
      if (index < 0) return;
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? shown.length - 1 :
        (index + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1) + shown.length) % shown.length;
      shown[next].focus();
    });
    listen(window, "hashchange", () => {
      const hash = location.hash.slice(1);
      if (!hash || records.has(hash) || Object.hasOwn(aliases, hash)) {
        select(resolve(hash), { history: false });
      }
    });
    const finishTransition = () => {
      if (!switching) return;
      skipTransition = true;
      animation?.finish();
    };
    listen(motionPreference, "change", finishTransition);
    listen(window, "resize", finishTransition, { passive: true });
    listen(document, "visibilitychange", () => {
      if (document.hidden) finishTransition();
    });
    listen(window, "pagehide", finishTransition);
    renumber();
    listen(crateView, "change", () => { renumber(); paintNumbers(active); });
    const crate = createCrate({ room, records, showRecord, recordMotion, getActive: () => active });
    disposeCollection = () => { disposed = true; animation?.cancel(); controller.enabled = false; controller.stop(); crate.dispose(); };
    // The crate's box and pile are silent: no soundtrack until a record lands.
    showRecord(active, { audio: !(crateView.matches && active === "home") });
    initialized = true;
    crate.start();
    revealSleeve(active);
    document.body.classList.add("enhanced");
    document.getElementById("interaction-controls").hidden = false;
  }

  // Desktop crate (see the matching block in css/index.css). The box set opens
  // on the first scroll and spills its records; picking one glides down to the
  // deck and drops the needle, then the record grows into the page background
  // while its liner notes fill the screen. Eject rewinds it back into its sleeve.
  // Routes are unchanged: #home means "nothing on the turntable".
  function createCrate({ room, records, showRecord, recordMotion, getActive }) {
    const scene = document.getElementById("crate-scene");
    const box = document.getElementById("crate-box");
    const card = document.getElementById("crate-card");
    const flipButton = box?.querySelector(".crate-flip-button");
    const cue = document.getElementById("crate-cue");
    const hint = document.getElementById("crate-hint");
    const decoys = scene?.querySelector(".crate-decoys");
    const collection = scene?.querySelector(".collection");
    const deck = room.querySelector(".turntable-column");
    const notesJump = document.getElementById("notes-jump");
    const notes = document.getElementById("liner-notes");
    const footer = document.querySelector(".footer");
    const player = document.getElementById("footer-player");
    const toast = document.getElementById("crate-toast");
    const backdrop = document.getElementById("backdrop-vinyl");
    const spin = backdrop?.querySelector(".backdrop-spin");
    const skip = document.querySelector(".skip-link");
    const ejects = [...document.querySelectorAll("[data-eject]")];
    const ready = Boolean(scene && box?.querySelector(".crate-tilt") && card && flipButton && cue && hint && decoys && collection && deck &&
      notesJump && notes && footer && player && toast && backdrop && spin);
    const idle = { on: () => false, start() { }, switchTo: async () => { }, focus() { }, nudgeEject() { }, dispose() { } };
    if (!ready) return idle;

    // Shown only in the crate (the box, cue, decoys and hint are CSS-only).
    const parts = [player, toast, backdrop];
    const front = card.querySelector(".crate-front");
    const back = card.querySelector(".crate-back");
    const easing = "cubic-bezier(.45,0,.2,1)";
    const ghosts = new Set();
    let stage = null;
    let lockedUntil = 0;
    let toastTimer = 0;
    let nudgeTimer = 0;
    let lastEjected = null;
    const on = () => crateView.matches && stage !== null;
    const ms = (value) => motionPreference.matches || document.hidden ? 0 : value;
    const wait = (value) => new Promise((resolve) => setTimeout(resolve, ms(value)));
    const firstSleeve = () => collection.querySelector('.sleeve:not([data-record="home"])');

    function setStage(next) {
      stage = next;
      document.body.dataset.crate = next;
      box.inert = next !== "box";
      // The pile stays clickable while the deck glides in, so a second pick can
      // be told to wait for an eject instead of being silently ignored.
      collection.inert = next === "box" || next === "playing";
      deck.inert = true;
      notes.inert = next !== "playing";
      player.inert = next !== "playing";
      if (skip) skip.textContent = next === "playing" ? "Skip to liner notes" : "Skip to the records";
      if (next !== "box") leanTo(0, 0);
    }

    // --- Hover tilt: the standing box leans toward the mouse (up to 10°) and
    // a light sheen slides across the cover. Eased per frame; the loop stops
    // once it settles. Uses the `rotate` property, so it composes with the
    // box's own resting tilt and tip (css: .crate-tilt). ---
    const tilt = box.querySelector(".crate-tilt");
    let aim = { x: 0, y: 0 };
    const lean = { x: 0, y: 0 };
    let leanFrame = 0;
    let leanTime = 0;
    function renderLean(now) {
      leanFrame = 0;
      const dt = Math.min((now - (leanTime || now)) / 1000, .05);
      leanTime = now;
      const follow = 1 - Math.exp(-6 * dt);
      lean.x += (aim.x - lean.x) * follow;
      lean.y += (aim.y - lean.y) * follow;
      const amount = Math.min(1, Math.hypot(lean.x, lean.y));
      // Face the cursor: right turns about Y, down tips about X (negative).
      tilt.style.rotate = amount < .002 ? "" : `${(-lean.y).toFixed(3)} ${lean.x.toFixed(3)} 0 ${(amount * 10).toFixed(2)}deg`;
      box.style.setProperty("--gx", lean.x.toFixed(3));
      box.style.setProperty("--gy", lean.y.toFixed(3));
      if (Math.abs(aim.x - lean.x) + Math.abs(aim.y - lean.y) > .002) leanFrame = requestAnimationFrame(renderLean);
      else leanTime = 0;
    }
    function leanTo(x, y) {
      aim = { x, y };
      leanFrame ||= requestAnimationFrame(renderLean);
    }
    const clampUnit = (value) => Math.max(-1, Math.min(1, value));
    listen(window, "pointermove", (event) => {
      if (!on() || stage !== "box" || event.pointerType !== "mouse" || motionPreference.matches) return;
      leanTo(clampUnit(event.clientX / innerWidth * 2 - 1), clampUnit(event.clientY / innerHeight * 2 - 1));
    });
    listen(document.documentElement, "mouseleave", () => leanTo(0, 0));
    listen(motionPreference, "change", () => leanTo(0, 0));

    // --- The box set: drag or click turns it over (like the business card) ---
    let angle = 0;
    let flipDrag = null;
    let flipFrame = 0;
    const renderCard = () => { flipFrame = 0; card.style.transform = `rotateY(${angle.toFixed(2)}deg)`; };
    const showingBack = () => Math.abs(Math.round(angle / 180)) % 2 === 1;
    function settleCard(toFront = false) {
      angle = Math.round(angle / 180) * 180;
      if (toFront && showingBack()) angle += 180;
      card.classList.add("is-settling");
      cancelAnimationFrame(flipFrame);
      renderCard();
      const reversed = showingBack();
      flipButton.setAttribute("aria-pressed", String(reversed));
      front.setAttribute("aria-hidden", String(reversed));
      back.setAttribute("aria-hidden", String(!reversed));
    }
    const endFlip = (event, cancelled) => {
      if (!flipDrag || event.pointerId !== flipDrag.id) return;
      const { moved } = flipDrag;
      flipDrag = null;
      card.classList.remove("is-dragging");
      if (card.hasPointerCapture(event.pointerId)) card.releasePointerCapture(event.pointerId);
      if (!moved && !cancelled) angle += 180;
      settleCard();
    };
    listen(card, "pointerdown", (event) => {
      if (stage !== "box" || flipDrag || !event.isPrimary || event.button !== 0) return;
      flipDrag = { id: event.pointerId, x: event.clientX, angle, moved: false };
      try { card.setPointerCapture(event.pointerId); } catch { /* Capture is optional. */ }
    });
    listen(card, "pointermove", (event) => {
      if (!flipDrag || event.pointerId !== flipDrag.id) return;
      const dx = event.clientX - flipDrag.x;
      if (!flipDrag.moved && Math.abs(dx) < 6) return;
      flipDrag.moved = true;
      card.classList.remove("is-settling");
      card.classList.add("is-dragging");
      angle = flipDrag.angle + dx * .5;
      flipFrame ||= requestAnimationFrame(renderCard);
    });
    listen(card, "pointerup", (event) => endFlip(event, false));
    listen(card, "pointercancel", (event) => endFlip(event, true));
    listen(card, "lostpointercapture", (event) => endFlip(event, true));
    listen(card, "dragstart", (event) => event.preventDefault());
    listen(flipButton, "click", () => { angle += 180; settleCard(); });

    // --- Box <-> pile: one gesture plays one whole move ---
    function lock(duration) { lockedUntil = performance.now() + ms(duration); }
    function spill() {
      if (stage !== "box") return;
      // Spilling from the back cover turns the box to its front on the way down.
      settleCard(true);
      setStage("pile");
      lock(1250);
    }
    function pack() {
      if (stage !== "pile") return;
      setStage("box");
      lock(1100);
    }
    function nudge() {
      clearTimeout(nudgeTimer);
      scene.classList.remove("is-nudging");
      void scene.offsetWidth; // restart the animation
      scene.classList.add("is-nudging");
      nudgeTimer = setTimeout(() => scene.classList.remove("is-nudging"), 1100);
      lock(800);
    }
    function step(direction) {
      if (!on() || (stage !== "box" && stage !== "pile")) return;
      const now = performance.now();
      // Trackpads keep sending momentum for a second: stay locked until the
      // stream pauses, so one flick never spills and then nudges.
      if (now < lockedUntil) { lockedUntil = Math.max(lockedUntil, now + 220); return; }
      if (direction > 0) { if (stage === "box") spill(); else nudge(); }
      else if (stage === "pile") pack();
    }
    listen(window, "wheel", (event) => {
      if (!on() || (stage !== "box" && stage !== "pile") || event.ctrlKey) return;
      event.preventDefault();
      if (Math.abs(event.deltaY) >= 4) step(Math.sign(event.deltaY));
    }, { passive: false });
    listen(document, "keydown", (event) => {
      if (!on() || (stage !== "box" && stage !== "pile") || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const control = event.target.closest?.("button, a, input, textarea, select, [contenteditable]");
      const down = ["ArrowDown", "PageDown"].includes(event.key) || (event.key === " " && !control && !event.shiftKey);
      const up = ["ArrowUp", "PageUp"].includes(event.key) || (event.key === " " && !control && event.shiftKey);
      if (!down && !up) return;
      event.preventDefault();
      step(down ? 1 : -1);
    });
    let touchY = null;
    listen(window, "touchstart", (event) => { touchY = event.touches[0]?.clientY ?? null; }, { passive: true });
    listen(window, "touchend", (event) => {
      if (touchY === null) return;
      const dy = touchY - (event.changedTouches[0]?.clientY ?? touchY);
      touchY = null;
      if (Math.abs(dy) > 40) step(Math.sign(dy));
    }, { passive: true });
    listen(cue, "click", spill);
    listen(skip, "click", (event) => {
      if (!on()) return;
      event.preventDefault();
      if (stage === "playing") { records.get(getActive()).panel.querySelector("h2").focus({ preventScroll: true }); return; }
      spill();
      setTimeout(() => firstSleeve()?.focus(), ms(700));
    });

    // --- Flights: an inert copy of the record crosses the page ---
    const center = (rect) => [rect.left + rect.width / 2, rect.top + rect.height / 2];
    // The transform that puts a box drawn at `rect` onto a disc of `size` at (x, y).
    const toward = (rect, x, y, size, turn = 0) => {
      const [cx, cy] = center(rect);
      return `translate(${(x - cx).toFixed(1)}px, ${(y - cy).toFixed(1)}px) rotate(${turn}deg) scale(${(size / rect.width).toFixed(4)})`;
    };
    // Where a record rests half out of its sleeve in the pile; `shiftY` adds the
    // glide still to come when the pile is out of view.
    function discOf(id, shiftY = 0) {
      const sleeve = records.get(id).sleeve;
      const art = sleeve.querySelector(".sleeve-art").getBoundingClientRect();
      const turn = parseFloat(getComputedStyle(sleeve.closest("li")).getPropertyValue("--r")) || 0;
      const size = sleeve.querySelector(".sleeve-art").offsetWidth * .92;
      const [cx, cy] = center(art);
      const out = size * .46;
      return { x: cx + Math.cos(turn * Math.PI / 180) * out, y: cy + shiftY + Math.sin(turn * Math.PI / 180) * out, size, turn };
    }
    function ghostOf(id, rect) {
      const ghost = recordMotion.cloneNode(true);
      ghost.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
      ghost.removeAttribute("id");
      ghost.classList.add("crate-ghost");
      // Its own label colours, whatever record the page moves on to meanwhile.
      ghost.dataset.record = id;
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      // Inline, so vinyl.css (loaded later) cannot pull it back into the deck.
      Object.assign(ghost.style, { position: "fixed", zIndex: "15", margin: "0", pointerEvents: "none", left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      document.body.append(ghost);
      ghosts.add(ghost);
      return ghost;
    }
    async function fly(target, keyframes, duration, options = {}) {
      if (!ms(duration) || !target.animate) return;
      const run = target.animate(keyframes, { duration, easing, fill: "forwards", ...options });
      try { await run.finished; } catch { /* Cancelled: the end state is applied anyway. */ }
      return run;
    }
    const land = (ghost) => { ghost.remove(); ghosts.delete(ghost); };
    // The engine has reached one of `states` (or `timeout` ms have passed).
    const reached = (states, timeout) => new Promise((resolve) => {
      const check = () => { if (states.includes(engine.state)) finish(); };
      const finish = () => { clearTimeout(timer); engine.removeEventListener("change", check); resolve(); };
      const timer = setTimeout(finish, timeout);
      engine.addEventListener("change", check);
      check();
    });
    function paintBackdrop(id) {
      const copy = document.getElementById("record").cloneNode(true);
      copy.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
      copy.removeAttribute("id");
      copy.removeAttribute("style");
      spin.replaceChildren(copy);
      backdrop.dataset.record = id;
    }

    // --- Pick: glide down, land, needle drop, then the record becomes the page ---
    async function play(id) {
      // A shared link arriving at the box: spill first, then pick from the pile.
      if (stage === "box") { spill(); await wait(1350); }
      // Start fetching the song now, so the needle can drop the moment it lands.
      engine.preload(id);
      const from = discOf(id);
      showRecord(id, { audio: false });
      // Where the record sits once the deck has glided up into view.
      const resting = recordMotion.getBoundingClientRect();
      const glide = deck.getBoundingClientRect().top - room.getBoundingClientRect().top;
      const target = { left: resting.left, top: resting.top - glide, width: resting.width, height: resting.height };
      const ghost = ghostOf(id, target);
      recordMotion.style.visibility = "hidden";
      setStage("deck");
      // Paint the giant record now, invisibly, while the flight is still light work.
      paintBackdrop(id);
      backdrop.classList.add("is-warming");
      room.scrollTop = 0;
      await fly(ghost, [
        { transform: toward(target, from.x, from.y, from.size, from.turn) },
        { transform: "translateY(-16px) scale(1.035)", offset: .82 },
        { transform: "none" }
      ], 1100);
      land(ghost);
      recordMotion.style.visibility = "";
      // Needle drop (the tonearm follows the engine, app.js), then straight on:
      // the zoom begins once the arm is moving, without waiting for the sound.
      if (engine.section === id) void engine.play();
      else engine.select(id);
      await Promise.all([wait(550), reached(["starting", "playing", "blocked", "error"], 1600)]);
      // The notes start rising in as the zoom settles, not after it.
      const notesIn = setTimeout(() => document.body.classList.add("crate-notes-in"), ms(ZOOM * .68));
      await zoom(true);
      clearTimeout(notesIn);
      // Off-screen work stops once the deck leaves the layout (the record
      // controller and tonearm loop both pause).
      deck.hidden = true;
      clearZoom();
      setStage("playing");
      document.body.classList.remove("crate-notes-in");
      tipEject();
    }

    // --- Camera zoom between the deck and the background record ---
    // The whole deck scales about its record's centre and slides until that
    // record covers the background record exactly; the platter, tonearm and
    // labels fade on the way, and the two records cross-fade at the end.
    const ZOOM = 1300;
    let zoomRuns = [];
    const zoomParts = () => [...deck.querySelectorAll(".deck-heading, .platter, .tonearm, .deck-signature")];
    async function zoom(into) {
      const duration = ms(ZOOM);
      deck.style.transition = "none";
      // Lighter while it scales: no tonearm drop-shadow to re-render (css).
      deck.classList.add("is-zooming");
      const record = recordMotion.getBoundingClientRect();
      const box = deck.getBoundingClientRect();
      const target = backdrop.getBoundingClientRect();
      const [rx, ry] = center(record);
      const [tx, ty] = center(target);
      deck.style.transformOrigin = `${(rx - box.left).toFixed(1)}px ${(ry - box.top).toFixed(1)}px`;
      const far = `translate(${(tx - rx).toFixed(1)}px, ${(ty - ry).toFixed(1)}px) scale(${(target.width / record.width).toFixed(4)})`;
      // The giant record takes over (or hands back) during the last stretch.
      const handover = () => {
        if (into) {
          // Line its label up with the deck record's, so the cross-fade has no ghosting.
          const spinning = spin.getAnimations()[0];
          const turned = spinning ? (Number(spinning.currentTime) % 1800) / 1800 * 360 : 0;
          backdrop.style.rotate = `${(((engine.angle - turned) % 360) + 360) % 360}deg`;
          backdrop.classList.remove("is-warming");
          backdrop.classList.add("is-on");
        } else backdrop.classList.remove("is-on", "is-warming");
      };
      if (!duration) {
        handover();
        footer.dataset.deck = into ? "playing" : "";
        if (!into) { deck.style.transformOrigin = ""; deck.style.transition = ""; deck.classList.remove("is-zooming"); }
        return;
      }
      const options = { duration, easing, fill: "both", direction: into ? "normal" : "reverse" };
      zoomRuns = [
        deck.animate([{ transform: "none" }, { transform: far }], options),
        ...zoomParts().map((part) => part.animate([{ opacity: 1 }, { opacity: 0, offset: .55 }, { opacity: 0 }], options)),
        recordMotion.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], options)
      ];
      const timer = setTimeout(handover, into ? duration * .6 : 0);
      // Meanwhile the deck's crimson corners travel between the turntable and
      // the footer, framing the player: the turntable becomes the footer bar.
      const morphing = morphCorners(into);
      await Promise.all([...zoomRuns.map((run) => run.finished.catch(() => { })), morphing]);
      clearTimeout(timer);
      handover();
    }
    function clearZoom() {
      zoomRuns.forEach((run) => run.cancel());
      zoomRuns = [];
      deck.style.transformOrigin = "";
      deck.style.transition = "";
      deck.classList.remove("is-zooming");
      deck.querySelectorAll(".deck-corner").forEach((corner) => { corner.style.opacity = ""; });
    }

    // footer[data-deck]: "" shows the motto; "arriving" has rolled it away and
    // holds the player's (empty) frame; "playing" fades the player in.
    let morphTimer = 0;
    async function morphCorners(toFooter) {
      const pieces = [...deck.querySelectorAll(".deck-corner")];
      const onDeck = pieces.map((piece) => piece.getBoundingClientRect());
      const slot = player.getBoundingClientRect();
      const inFooter = [
        { left: slot.left - 6, top: slot.top - 6, width: 12, height: 12 },
        { left: slot.right - 6, top: slot.bottom - 6, width: 12, height: 12 }
      ];
      const [from, to] = toFooter ? [onDeck, inFooter] : [inFooter, onDeck];
      pieces.forEach((piece) => { piece.style.opacity = "0"; });
      footer.classList.add("is-morphing");
      clearTimeout(morphTimer);
      footer.dataset.deck = "arriving";
      // On the way back the motto returns once the player has faded.
      if (!toFooter) morphTimer = setTimeout(() => { footer.dataset.deck = ""; }, ms(320));
      const flying = from.map((rect, index) => {
        const piece = document.createElement("span");
        piece.className = `crate-corner ${index ? "is-bottom" : "is-top"}`;
        piece.setAttribute("aria-hidden", "true");
        Object.assign(piece.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
        document.body.append(piece);
        ghosts.add(piece);
        return piece;
      });
      const runs = flying.map((piece, index) => {
        const start = from[index];
        const end = to[index];
        // Top corner scales from its top-left, bottom corner from its bottom-right.
        const dx = index ? end.left + end.width - start.left - start.width : end.left - start.left;
        const dy = index ? end.top + end.height - start.top - start.height : end.top - start.top;
        return piece.animate([
          { transform: "none" },
          { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${(end.width / start.width).toFixed(3)})` }
        ], { duration: ms(900), delay: ms(toFooter ? 180 : 80), easing, fill: "both" });
      });
      await Promise.all(runs.map((run) => run.finished.catch(() => { })));
      flying.forEach((piece) => { piece.remove(); ghosts.delete(piece); });
      footer.classList.remove("is-morphing");
      if (toFooter) footer.dataset.deck = "playing";
      else pieces.forEach((piece) => { piece.style.opacity = ""; });
    }

    // --- Eject: rewind, back onto the deck, and home into its sleeve ---
    async function eject() {
      const id = getActive();
      const entry = records.get(id);
      deck.hidden = false;
      recordMotion.style.visibility = "";
      setStage("deck");
      // The camera pulls back out of the record while the song rewinds.
      backdrop.classList.add("is-rewinding");
      const rewinding = engine.rewind(.8);
      await zoom(false);
      clearZoom();
      await rewinding;
      backdrop.classList.remove("is-rewinding");
      room.scrollTop = 0;
      await wait(120);
      // Lift off and fly home while the page glides back up to the pile.
      const lift = recordMotion.getBoundingClientRect();
      const ghost = ghostOf(id, lift);
      recordMotion.style.visibility = "hidden";
      entry.sleeve.classList.add("is-returning");
      showRecord("home", { audio: false });
      const glide = room.getBoundingClientRect().top - scene.getBoundingClientRect().top;
      const home = discOf(id, glide);
      setStage("pile");
      await fly(ghost, [
        { transform: "none" },
        { transform: "translateY(-14px) scale(1.03)", offset: .15 },
        { transform: toward(lift, home.x, home.y, home.size, home.turn) }
      ], 1000);
      land(ghost);
      entry.sleeve.classList.remove("is-returning");
      recordMotion.style.visibility = "";
      lastEjected = id;
    }

    async function switchTo(next) {
      if (!on()) return;
      const current = getActive();
      if (current !== "home") await eject();
      if (next !== "home" && on()) await play(next);
    }

    function focus(id) {
      if (!on()) return;
      if (id !== "home") records.get(id).panel.querySelector("h2").focus({ preventScroll: true });
      else if (stage === "pile" && !collection.contains(document.activeElement)) {
        (lastEjected ? records.get(lastEjected).sleeve : firstSleeve())?.focus({ preventScroll: true });
      }
    }

    function nudgeEject(message = "Eject first ⏏", duration = 1800) {
      clearTimeout(toastTimer);
      ejects.forEach((button) => { button.classList.remove("is-nudging"); void button.offsetWidth; button.classList.add("is-nudging"); });
      toast.textContent = message;
      toastTimer = setTimeout(() => {
        toast.textContent = "";
        ejects.forEach((button) => button.classList.remove("is-nudging"));
      }, duration);
    }

    // The first record a visitor plays: point out the way back, once.
    function tipEject() {
      try {
        if (localStorage.getItem("portorio-eject-tip")) return;
        localStorage.setItem("portorio-eject-tip", "1");
      } catch { return; }
      nudgeEject("⏏ Eject to go back to the crate", 4200);
    }

    // The footer player's controls (docking, Play/Pause, Mute) are wired by
    // app.js, which shares them with the detail pages.
    function enter() {
      // Apply the first stage without gliding there.
      document.body.classList.add("crate-instant");
      requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove("crate-instant")));
      parts.forEach((part) => { part.hidden = false; });
      // Tech Stack has no record on desktop (e.g. after widening a phone-sized window).
      if (getActive() === "skills") showRecord("home", { audio: false });
      const id = getActive();
      if (id === "home") {
        // The box and pile are silent.
        if (engine.intent || ["loading", "starting", "playing", "scratching"].includes(engine.state)) engine.stop();
        deck.hidden = false;
        backdrop.classList.remove("is-on");
        footer.dataset.deck = "";
        setStage("box");
      } else {
        // A shared link (or a return from a project page) goes straight to the record.
        paintBackdrop(id);
        backdrop.classList.add("is-on");
        deck.hidden = true;
        footer.dataset.deck = "playing";
        setStage("playing");
      }
    }
    function leave() {
      ghosts.forEach((ghost) => ghost.remove());
      ghosts.clear();
      clearZoom();
      parts.forEach((part) => { part.hidden = true; });
      backdrop.classList.remove("is-on", "is-rewinding", "is-warming");
      backdrop.style.rotate = "";
      clearTimeout(morphTimer);
      delete footer.dataset.deck;
      footer.classList.remove("is-morphing");
      document.body.classList.remove("crate-notes-in");
      deck.hidden = false;
      recordMotion.style.visibility = "";
      [box, collection, deck, notes, player].forEach((part) => { part.inert = false; });
      scene.classList.remove("is-nudging");
      angle = 0;
      settleCard();
      cancelAnimationFrame(leanFrame);
      leanFrame = 0;
      aim = { x: 0, y: 0 };
      Object.assign(lean, aim);
      tilt.style.rotate = "";
      box.style.removeProperty("--gx");
      box.style.removeProperty("--gy");
      if (skip) skip.textContent = "Skip to liner notes";
      stage = null;
      delete document.body.dataset.crate;
    }

    return {
      on,
      start() {
        listen(crateView, "change", () => { if (crateView.matches) enter(); else leave(); });
        if (crateView.matches) enter();
      },
      switchTo,
      focus,
      nudgeEject,
      dispose() {
        ghosts.forEach((ghost) => ghost.remove());
        clearTimeout(toastTimer);
        clearTimeout(nudgeTimer);
        clearTimeout(morphTimer);
        cancelAnimationFrame(flipFrame);
        cancelAnimationFrame(leanFrame);
      }
    };
  }

  function initializeSkills() {
    const skills = document.querySelector(".skills-grid");
    if (!skills) return;
    skills.classList.add("skills-interactive");
    skills.querySelectorAll(".skill-card").forEach((card) => {
      const toggle = card.querySelector(".skill-toggle");
      if (!toggle) return;
      toggle.hidden = false;
      let pinned = false;
      const show = (visible) => {
        card.classList.toggle("logos-visible", visible);
        toggle.setAttribute("aria-pressed", String(visible));
        toggle.textContent = `${visible ? "Hide" : "Show"} logos ${visible ? "−" : "+"}`;
      };
      listen(card, "pointerenter", (event) => {
        if (event.pointerType === "mouse") show(true);
      });
      listen(card, "pointerleave", (event) => {
        if (event.pointerType === "mouse" && !pinned && !card.contains(document.activeElement)) show(false);
      });
      listen(card, "focusin", () => {
        if (toggle.matches(":focus-visible")) show(true);
      });
      listen(card, "focusout", (event) => {
        if (!card.contains(event.relatedTarget) && !pinned) show(false);
      });
      listen(card, "click", () => {
        pinned = !card.classList.contains("logos-visible");
        show(pinned);
      });
      listen(card, "keydown", (event) => {
        if (event.key === "Escape") { pinned = false; show(false); }
      });
    });
  }

  // Business card: drag to turn it in 3D, like LinkedIn's card; on release it
  // springs to the nearest face, carrying the finger's speed. A tap (or the
  // keyboard button) turns it over. Only `transform` changes, once per frame.
  function initializeBusinessCard() {
    const card = document.getElementById("card-flip");
    const button = document.querySelector(".card-flip-button");
    const hint = document.querySelector(".card-hint");
    if (!card || !button) return;
    const front = card.querySelector(".card-front");
    const back = card.querySelector(".card-back");
    const DEG_PER_PX = .5;
    let rx = 0;
    let ry = 0;
    let rz = 0; // only used briefly to spin an upside-down card upright
    let drag = null;
    let frame = 0;
    const render = () => {
      frame = 0;
      card.style.transform = `rotateZ(${rz}deg) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    };
    const schedule = () => { frame ||= requestAnimationFrame(render); };
    // The front faces the viewer while its normal points at them: cos(rx)·cos(ry) > 0.
    const sync = () => {
      const showingBack = Math.cos(rx * Math.PI / 180) * Math.cos(ry * Math.PI / 180) < 0;
      button.setAttribute("aria-pressed", String(showingBack));
      front.setAttribute("aria-hidden", String(showingBack));
      back.setAttribute("aria-hidden", String(!showingBack));
    };
    const settle = (vx = 0, vy = 0) => {
      // Project ~160 ms of momentum (capped so a hard flick adds at most about
      // one extra half-turn), then land on the nearest face.
      const snap = (angle, velocity) => Math.round((angle + Math.max(-1.2, Math.min(1.2, velocity)) * 160) / 180) * 180;
      rx = snap(rx, vy);
      ry = snap(ry, vx);
      // With reduced motion there is no spring, so land upright straight away.
      if (motionPreference.matches && upsideDown()) { rx -= 180; ry += 180; }
      card.classList.add("is-settling");
      cancelAnimationFrame(frame);
      render();
      sync();
    };
    // Tipped over the top (an odd number of half-turns on X) the face reads upside down.
    const upsideDown = () => Math.abs(Math.round(rx / 180)) % 2 === 1;
    // rotateX(180°) looks the same as rotateY(180°) + rotateZ(180°): switch to that
    // form without animating, then turn Z back to 0, an in-plane spin to upright.
    const rightSideUp = () => {
      rx -= 180;
      ry += 180;
      rz = 180;
      card.classList.remove("is-settling");
      render();
      void card.offsetWidth; // commit the identical-looking pose before animating
      card.classList.add("is-righting");
      rz = 0;
      render();
    };
    const turnOver = () => { ry += 180; settle(); };
    const end = (event, cancelled) => {
      if (!drag || event.pointerId !== drag.id) return;
      const { moved, ignored, vx, vy, lastTime } = drag;
      drag = null;
      card.classList.remove("is-dragging");
      if (card.hasPointerCapture(event.pointerId)) card.releasePointerCapture(event.pointerId);
      if (ignored) return;
      if (!moved) { if (!cancelled) turnOver(); return; }
      // Holding still before letting go means no fling.
      const fresh = event.timeStamp - lastTime < 80;
      settle(fresh ? vx : 0, fresh ? vy : 0);
    };

    button.hidden = false;
    if (hint) hint.hidden = false;
    // Prepare the 3D layers while the card is near the screen, so even the first
    // turn is smooth; release them when it scrolls away.
    if (typeof IntersectionObserver === "function") {
      const observer = new IntersectionObserver(([entry]) => card.classList.toggle("is-near", entry.isIntersecting), { rootMargin: "300px 0px" });
      observer.observe(card);
      lifetime.signal.addEventListener("abort", () => observer.disconnect());
    }
    listen(card, "pointerdown", (event) => {
      if (drag || !event.isPrimary || event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, rx, ry, lastX: event.clientX, lastY: event.clientY, lastTime: event.timeStamp, vx: 0, vy: 0, moved: false };
      try { card.setPointerCapture(event.pointerId); } catch { /* Capture is optional. */ }
    });
    listen(card, "pointermove", (event) => {
      if (!drag || drag.ignored || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 6) return;
        // On touch, a mostly vertical start is a page scroll: leave the card alone.
        if (event.pointerType !== "mouse" && Math.abs(dy) > Math.abs(dx)) {
          drag.ignored = true;
          return;
        }
        drag.moved = true;
        card.classList.remove("is-settling", "is-righting");
        card.classList.add("is-dragging");
      }
      ry = drag.ry + dx * DEG_PER_PX;
      rx = drag.rx - dy * DEG_PER_PX;
      const dt = Math.max(1, event.timeStamp - drag.lastTime);
      // Smoothed angular velocity in degrees per millisecond.
      drag.vx = drag.vx * .6 + ((event.clientX - drag.lastX) * DEG_PER_PX / dt) * .4;
      drag.vy = drag.vy * .6 + (-(event.clientY - drag.lastY) * DEG_PER_PX / dt) * .4;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      drag.lastTime = event.timeStamp;
      schedule();
    });
    listen(card, "pointerup", (event) => end(event, false));
    // A vertical swipe on touch hands the gesture to page scrolling.
    listen(card, "pointercancel", (event) => end(event, true));
    listen(card, "lostpointercapture", (event) => end(event, true));
    listen(card, "transitionend", (event) => {
      if (event.target !== card || event.propertyName !== "transform") return;
      if (card.classList.contains("is-righting")) { card.classList.remove("is-righting"); return; }
      card.classList.remove("is-settling");
      if (!drag && upsideDown()) rightSideUp();
    });
    listen(button, "click", turnOver);
    lifetime.signal.addEventListener("abort", () => cancelAnimationFrame(frame));
  }

  // Desktop cards: each project's tools (and the known tools of some sessions
  // and studies) as a row of logos on the right of the card.
  function initializeToolRows() {
    if (typeof window.portorioToolRow !== "function") return;
    const split = (text) => text.split("·").map((tool) => tool.trim()).filter(Boolean);
    document.querySelectorAll(".track").forEach((track) => {
      const tech = track.querySelector(".track-tech");
      if (tech) track.append(window.portorioToolRow(split(tech.textContent)));
    });
    document.querySelectorAll(".liner-entry[data-credits]").forEach((entry) => entry.append(window.portorioToolRow(split(entry.dataset.credits))));
  }

  initializeCollection();
  initializeToolRows();
  initializeSkills();
  initializeBusinessCard();
  return () => { lifetime.abort(); disposeCollection(); };
};
