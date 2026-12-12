(() => {
  "use strict";
  const base = new URL("../", document.currentScript.src);
  // The ?v= on app.js's own URL (cache-busting) is passed on to the scripts it loads.
  const version = new URL(document.currentScript.src).search;
  const homePath = new URL("index.html", base).pathname;
  const detailPath = new URL("detail_PJ.html", base).pathname;
  const isDetail = (url) => url.pathname === detailPath;
  const experiencePath = new URL("detail_exp.html", base).pathname;
  const isExperience = (url) => url.pathname === experiencePath;
  const pageFiles = { home: "index.html", detail: "detail_PJ.html", experience: "detail_exp.html" };
  const isHome = (url) => url.pathname === homePath || url.pathname === base.pathname;
  const loadScript = (file) => new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL(`js/${file}${version}`, base);
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });

  // Theme: the inline <head> script resolves the first paint; this keeps it in sync afterwards.
  const THEME_KEY = "portorio-theme";
  const root = document.documentElement;
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const savedTheme = () => {
    try {
      const value = localStorage.getItem(THEME_KEY);
      return value === "dark" || value === "light" ? value : null;
    } catch { return null; }
  };
  const syncThemeToggles = () => document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.hidden = false;
    button.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
  });
  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0b0b0b" : "#ffffff");
    syncThemeToggles();
  };
  document.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-theme-toggle]")) return;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem(THEME_KEY, next); } catch { /* Preference simply won't persist. */ }
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(() => applyTheme(next));
    else applyTheme(next);
  });
  systemDark.addEventListener("change", () => { if (!savedTheme()) applyTheme(systemDark.matches ? "dark" : "light"); });
  applyTheme(savedTheme() || root.dataset.theme || (systemDark.matches ? "dark" : "light"));
  // Shared stylesheets stay enabled across in-app navigation.
  const sharedStyles = /\/(playback|theme|crate|vinyl)\.css(\?.*)?$/;
  // Desktop crate; keep in sync with css/crate.css, css/index.css and js/index.js.
  const crateView = matchMedia("(min-width: 1100px) and (min-height: 560px)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // Labels of the records that have detail pages (01–05, as on the sleeves).
  const recordLabels = {
    projects: { title: "The Discography", side: "B", number: "02" },
    studies: { title: "The Origins", side: "C", number: "03" },
    experience: { title: "The Sessions", side: "D", number: "04" }
  };
  // The same record markup the turntable uses (vinyl.css), for the background.
  function pressRecord(id) {
    const label = recordLabels[id];
    const record = document.createElement("div");
    record.className = "record";
    const inner = document.createElement("div");
    inner.className = "record-label";
    const parts = [["label-brand", "PORTORIO RECORDS"], ["label-rule", ""], ["label-title", label.title.replace(" ", "\n")],
      ["label-side", `SIDE ${label.side}`], ["label-number", label.number], ["label-credit", "RIO RASYHA SYADZILY"],
      ["label-bottom", `PR—0${label.number} · ORIGINAL PRESSING`]];
    for (const [className, text] of parts) {
      const span = document.createElement("span");
      span.className = className;
      span.textContent = text;
      inner.append(span);
    }
    record.append(inner);
    return record;
  }

  // Tool logos (css/crate.css masks assets/tech/*.svg, monochrome). Tools
  // without a logo file show their name instead.
  const toolLogos = {
    "laravel": "laravel", "php": "php", "mysql": "mysql", "ionic angular": "ionic", "ionic": "ionic", "angular": "angular",
    "tailwind css": "tailwindcss", "bootstrap": "bootstrap", "javascript": "javascript", "capacitor": "capacitor",
    "local storage": "local-storage", "android studio": "androidstudio", "unity": "unity", "c#": "csharp",
    "pixel art": "pixel-art", "html": "html5", "css": "css3", "python": "python", "ruby": "ruby", "ruby on rails": "rails",
    "rpg maker": "rpgmaker", "aseprite": "aseprite"
  };
  // One tool: its logo and name (the name is visible text, or a hover label).
  const toolItem = (tool, className) => {
    const name = tool.trim();
    const item = document.createElement("li");
    item.className = className;
    const logo = toolLogos[name.toLowerCase()];
    if (logo) {
      const mark = document.createElement("span");
      mark.className = "tech-logo";
      mark.dataset.logo = logo;
      mark.setAttribute("aria-hidden", "true");
      item.append(mark);
    } else item.classList.add("is-plain");
    const label = document.createElement("span");
    label.className = "tool-name";
    label.textContent = name;
    item.append(label);
    return item;
  };
  // Desktop cards (home notes): a row of logos; names show on hover.
  window.portorioToolRow = (tools) => {
    const row = document.createElement("ul");
    row.className = "tool-row";
    row.setAttribute("aria-label", "Tools");
    tools.forEach((tool) => row.append(toolItem(tool, "tool")));
    return row;
  };
  // Detail pages (desktop): the tools grouped by area, like the old Tech Stack
  // cards. `groups` is [[area, [tools]], ...].
  window.portorioStack = (groups) => {
    const stack = document.createElement("div");
    stack.className = "stack-card";
    const label = document.createElement("div");
    label.className = "sidebar-label";
    label.textContent = "Stack";
    stack.append(label);
    groups.forEach(([area, tools], index) => {
      const group = document.createElement("div");
      group.className = "stack-group";
      const heading = document.createElement("h4");
      heading.textContent = `${String(index + 1).padStart(2, "0")} / ${area}`;
      const list = document.createElement("ul");
      tools.forEach((tool) => list.append(toolItem(tool, "stack-tag")));
      group.append(heading, list);
      stack.append(group);
    });
    return stack;
  };

  // The compact footer player (desktop): the page's own playback controls dock
  // between the record caption and Mute / Eject, with one Play/Pause toggle.
  // Home docks its deck panel (and index.js runs the crate around it); detail
  // pages dock their Play/Stop block and show their record in the background.
  function mountFooterPlayer(engine, { eject }) {
    const footer = document.querySelector(".footer");
    const player = document.getElementById("footer-player");
    const mute = document.getElementById("player-mute");
    const panel = document.querySelector(".deck-panel") || document.getElementById("detail-playback");
    if (!footer || !player || !mute || !panel) return () => { };
    const lifetime = new AbortController();
    const listen = (target, type, callback) => target?.addEventListener(type, callback, { signal: lifetime.signal });
    const detail = panel.id === "detail-playback";
    const backdrop = document.getElementById("backdrop-vinyl");
    const playButton = panel.querySelector("[data-play]");
    const stopButton = panel.querySelector("[data-stop]");
    const stopLabel = [stopButton.textContent, stopButton.getAttribute("aria-label")];
    const place = document.createComment(" playback controls ");
    panel.before(place);
    let docked = false;
    function showRecord() {
      const id = engine.section;
      if (!backdrop || !Object.hasOwn(recordLabels, id)) return;
      const label = recordLabels[id];
      document.getElementById("playing-side").textContent = `Side ${label.side} · Record ${label.number}`;
      document.getElementById("playing-title").textContent = label.title;
      backdrop.querySelector(".backdrop-spin").replaceChildren(pressRecord(id));
      backdrop.dataset.record = id;
      backdrop.hidden = false;
      // Already in place on arrival: no fade, so a page change can glide it.
      backdrop.style.transition = "none";
      backdrop.classList.add("is-right", "is-on");
      requestAnimationFrame(() => requestAnimationFrame(() => { backdrop.style.transition = ""; }));
    }
    function dock() {
      if (docked) return;
      docked = true;
      mute.before(panel);
      stopButton.textContent = "❚❚ Pause";
      stopButton.setAttribute("aria-label", "Pause record");
      player.hidden = false;
      if (detail) {
        // A detail page is always "on the turntable": the player stays.
        footer.dataset.deck = "playing";
        showRecord();
      }
    }
    function undock() {
      if (!docked) return;
      docked = false;
      place.after(panel);
      [stopButton.textContent] = stopLabel;
      stopButton.setAttribute("aria-label", stopLabel[1]);
      player.hidden = true;
      if (detail) {
        delete footer.dataset.deck;
        backdrop?.classList.remove("is-on");
        if (backdrop) backdrop.hidden = true;
      }
    }
    const sync = () => { if (crateView.matches) dock(); else undock(); };
    // Keep keyboard focus on the toggle when its other half takes over.
    listen(engine, "change", () => {
      const focused = document.activeElement;
      if ((focused === playButton || focused === stopButton) && !focused.offsetParent) {
        (focused === playButton ? stopButton : playButton).focus({ preventScroll: true });
      }
    });
    const syncMute = () => {
      mute.setAttribute("aria-pressed", String(engine.muted));
      mute.textContent = engine.muted ? "Unmute" : "Mute";
    };
    listen(mute, "click", () => engine.setMuted(!engine.muted));
    listen(engine, "change", syncMute);
    // Eject on a detail page: back to the crate, then the home page's own eject.
    if (detail) {
      listen(player.querySelector("[data-eject]"), "click", (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        eject();
      });
    }
    listen(crateView, "change", sync);
    sync();
    syncMute();
    return () => lifetime.abort();
  }

  function mountControls(engine) {
    const lifetime = new AbortController();
    const controls = document.getElementById("interaction-controls") || document.getElementById("detail-playback");
    if (!controls) return () => { };
    controls.hidden = false;
    const play = controls.querySelector("[data-play]");
    const stop = controls.querySelector("[data-stop]");
    const retry = controls.querySelector("[data-retry]");
    // Mobile only (css hides it on desktop, whose footer player has its own).
    const mute = controls.querySelector("[data-mute]");
    const status = controls.querySelector("[data-audio-status]");
    const arm = document.getElementById("tonearm-body");
    const spectrum = controls.querySelector("[data-spectrum]");
    // Thin, rounded bars mirrored around the centre line; quiet bars fade back.
    const paintBar = (bar, level) => {
      bar.setAttribute("height", level.toFixed(2));
      bar.setAttribute("y", ((48 - level) / 2).toFixed(2));
      bar.setAttribute("fill-opacity", (.35 + .65 * Math.min(1, (level - 4) / 28)).toFixed(2));
    };
    const bars = Array.from({ length: 24 }, (_, index) => {
      const bar = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      bar.setAttribute("x", String(index * 10 + 3.5));
      bar.setAttribute("width", "3");
      bar.setAttribute("rx", "1.5");
      paintBar(bar, 4);
      spectrum?.append(bar);
      return bar;
    });
    let levels = new Float32Array(24).fill(4);
    const responsiveSpectrum = controls.id === "detail-playback" && spectrum;
    let frequencies;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let idle = 0;
    let angle = -16;
    let drawnAngle = Infinity;
    let dragAngle = null; // set while the visitor is moving the tonearm by hand
    let heldAngle = null; // where a dropped arm waits while the track loads
    let lastTime = 0;
    let onScreen = true;
    const schedule = () => { if (!frame && !lifetime.signal.aborted) frame = requestAnimationFrame(draw); };
    // The arm and spectrum only matter while visible: skip frames when scrolled away.
    let visibility;
    if (typeof IntersectionObserver === "function") {
      // Callbacks only list targets whose visibility changed, so track each one.
      const visible = new Set();
      visibility = new IntersectionObserver((entries) => {
        entries.forEach((entry) => visible[entry.isIntersecting ? "add" : "delete"](entry.target));
        onScreen = visible.size > 0;
        if (onScreen) { lastTime = 0; schedule(); }
      });
      visibility.observe(controls);
      if (arm) visibility.observe(arm.ownerSVGElement);
    }
    const draw = (now) => {
      frame = 0;
      clearTimeout(idle);
      if (document.hidden || lifetime.signal.aborted || !onScreen) return;
      const engaged = ["starting", "playing", "scratching"].includes(engine.state);
      const progress = engine.duration ? engine.currentTime / engine.duration : 0;
      const target = engaged ? 12 + progress * 16 : heldAngle !== null && engine.state === "loading" ? heldAngle : -16;
      const dt = Math.min((now - (lastTime || now)) / 1000, .1);
      lastTime = now;
      const reduced = motion.matches;
      angle = dragAngle !== null ? dragAngle : reduced ? target : angle + (target - angle) * (1 - Math.exp(-7 * dt));
      // Each write re-renders the filtered SVG; skip sub-pixel changes.
      if (arm && Math.abs(angle - drawnAngle) > .03) {
        drawnAngle = angle;
        arm.setAttribute("transform", `rotate(${angle.toFixed(2)} 63 25)`);
      }
      const live = !reduced && ["playing", "scratching"].includes(engine.state) && engine.analyser;
      if (live) {
        frequencies ||= new Uint8Array(engine.analyser.frequencyBinCount);
        engine.analyser.getByteFrequencyData(frequencies);
      }
      let settling = false;
      bars.forEach((bar, index) => {
        let energy = 0;
        if (live && responsiveSpectrum) {
          const position = Math.pow(frequencies.length, index / (bars.length - 1)) - 1;
          const bin = Math.floor(position);
          const next = Math.min(bin + 1, frequencies.length - 1);
          energy = frequencies[bin] + (frequencies[next] - frequencies[bin]) * (position - bin);
        } else if (live) {
          const start = Math.floor(Math.pow(128, index / bars.length));
          const end = Math.min(128, Math.max(start + 1, Math.ceil(Math.pow(128, (index + 1) / bars.length))));
          for (let bin = start; bin < end; bin++) energy = Math.max(energy, frequencies[bin]);
        }
        // Tilt toward the highs and soften the curve so saturated bass bins don't
        // flatten into a solid wall of full-height bars.
        const tilt = .7 + .6 * index / Math.max(1, bars.length - 1);
        const height = 4 + Math.pow(Math.min(1, energy / 255 * tilt), 1.8) * 44;
        const previous = levels[index];
        levels[index] = reduced ? 4 : previous + (height - previous) * (1 - Math.exp(-18 * dt));
        if (Math.abs(levels[index] - 4) > .05) settling = true;
        // Only touch the DOM when the rendered value actually changes.
        const drawn = levels[index].toFixed(2);
        if (bar.dataset.h === drawn) return;
        bar.dataset.h = drawn;
        paintBar(bar, levels[index]);
      });
      if (live || settling || Math.abs(angle - target) > .02) schedule();
      // While engaged without a live spectrum (e.g. reduced motion), the arm only
      // drifts with track progress: check about once a second instead of every frame.
      else if (arm && engaged) idle = setTimeout(schedule, 1000);
    };
    const update = () => {
      if (engine.state !== "loading") heldAngle = null;
      const active = ["loading", "starting", "playing", "scratching"].includes(engine.state);
      play.disabled = active || engine.state === "error";
      play.textContent = engine.state === "blocked" ? "Start Music" : "▶ Play";
      play.setAttribute("aria-label", engine.state === "blocked" ? "Start Music" : "Play record");
      play.setAttribute("aria-pressed", String(active));
      stop.disabled = !arm && !engine.intent && ["stopped", "stopping"].includes(engine.state);
      retry.hidden = engine.state !== "error";
      if (mute) {
        mute.textContent = engine.muted ? "Unmute" : "Mute";
        mute.setAttribute("aria-pressed", String(engine.muted));
      }
      status.textContent = `${engine.tracks[engine.section]?.sectionTitle || "Record"} · ${engine.message}`;
      controls.dataset.playback = engine.state;
      document.body.dataset.playback = engine.state;
      arm?.ownerSVGElement.classList.toggle("is-engaged", active);
      schedule();
    };
    let resizeObserver;
    if (responsiveSpectrum) {
      let previousWidth = 0;
      const resizeSpectrum = () => {
        if (lifetime.signal.aborted) return;
        const bounds = spectrum.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const width = bounds.width * 48 / bounds.height;
        if (Math.abs(width - previousWidth) < .1) return;
        previousWidth = width;
        const count = Math.min(128, Math.max(12, Math.round(width / 10)));
        if (count !== bars.length) {
          // Preserve the current envelope as the number of samples changes.
          const previousLevels = levels;
          levels = Float32Array.from({ length: count }, (_, index) => {
            const position = index * (previousLevels.length - 1) / (count - 1);
            const left = Math.floor(position);
            const right = Math.min(left + 1, previousLevels.length - 1);
            return previousLevels[left] + (previousLevels[right] - previousLevels[left]) * (position - left);
          });
          while (bars.length > count) bars.pop().remove();
          const fragment = document.createDocumentFragment();
          while (bars.length < count) {
            const bar = document.createElementNS("http://www.w3.org/2000/svg", "rect");
            bars.push(bar);
            fragment.append(bar);
          }
          spectrum.append(fragment);
        }
        spectrum.setAttribute("viewBox", `0 0 ${width} 48`);
        const pitch = width / count;
        const barWidth = Math.min(3, pitch * .4);
        bars.forEach((bar, index) => {
          bar.setAttribute("x", String(index * pitch + (pitch - barWidth) / 2));
          bar.setAttribute("width", String(barWidth));
          bar.setAttribute("rx", String(barWidth / 2));
          paintBar(bar, levels[index]);
        });
        schedule();
      };
      resizeSpectrum();
      if (typeof ResizeObserver === "function") {
        resizeObserver = new ResizeObserver(resizeSpectrum);
        resizeObserver.observe(spectrum);
      } else window.addEventListener("resize", resizeSpectrum, { signal: lifetime.signal });
    }
    play.addEventListener("click", () => void engine.play(), { signal: lifetime.signal });
    // Hand-operated tonearm: swipe it onto the record to play, back off to stop;
    // a tap toggles. Play/Stop buttons remain the accessible controls.
    const armHits = arm ? [...arm.querySelectorAll(".arm-hit, .arm-hit-upper")] : [];
    if (armHits.length) {
      const svg = arm.ownerSVGElement;
      let drag = null;
      const pointerAngle = (event) => {
        const matrix = svg.getScreenCTM();
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        return Math.atan2(point.y - 25, point.x - 63) * 180 / Math.PI;
      };
      const finish = (event, commit) => {
        if (!drag || event.pointerId !== drag.id) return;
        const { moved } = drag;
        const dropped = dragAngle ?? angle;
        drag = null;
        dragAngle = null;
        svg.classList.remove("is-dragging");
        const handle = event.currentTarget;
        if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
        if (commit) {
          const active = ["loading", "starting", "playing", "scratching"].includes(engine.state);
          const onRecord = moved ? dropped > 2 : !active;
          if (onRecord && !active) {
            heldAngle = Math.max(4, Math.min(28, dropped));
            void engine.play();
          } else if (!onRecord && active) engine.stop();
        }
        lastTime = 0;
        schedule();
      };
      for (const handle of armHits) {
        handle.addEventListener("pointerdown", (event) => {
          if (drag || !event.isPrimary || event.button !== 0) return;
          event.preventDefault();
          drag = { id: event.pointerId, start: pointerAngle(event), from: angle, x: event.clientX, y: event.clientY, moved: false };
          try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Capture is optional. */ }
          svg.classList.add("is-dragging");
        }, { signal: lifetime.signal });
        handle.addEventListener("pointermove", (event) => {
          if (!drag || event.pointerId !== drag.id) return;
          if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
          drag.moved = true;
          const delta = ((pointerAngle(event) - drag.start + 540) % 360) - 180;
          dragAngle = Math.max(-20, Math.min(32, drag.from + delta));
          schedule();
        }, { signal: lifetime.signal });
        // Belt and braces for browsers that still try to scroll: keep the touch
        // gesture on the arm while it is being dragged.
        handle.addEventListener("touchmove", (event) => { if (drag) event.preventDefault(); }, { passive: false, signal: lifetime.signal });
        handle.addEventListener("pointerup", (event) => finish(event, true), { signal: lifetime.signal });
        handle.addEventListener("pointercancel", (event) => finish(event, false), { signal: lifetime.signal });
        handle.addEventListener("lostpointercapture", (event) => finish(event, true), { signal: lifetime.signal });
      }
    }
    retry.addEventListener("click", () => void engine.play(), { signal: lifetime.signal });
    mute?.addEventListener("click", () => engine.setMuted(!engine.muted), { signal: lifetime.signal });
    stop.addEventListener("click", () => engine.stop(), { signal: lifetime.signal });
    engine.addEventListener("change", update, { signal: lifetime.signal });
    document.addEventListener("visibilitychange", update, { signal: lifetime.signal });
    motion.addEventListener("change", update, { signal: lifetime.signal });
    update();
    return () => { lifetime.abort(); resizeObserver?.disconnect(); visibility?.disconnect(); cancelAnimationFrame(frame); clearTimeout(idle); };
  }

  function mountCredits(engine) {
    const dialog = document.getElementById("music-credits");
    const open = document.getElementById("music-credits-open");
    if (!dialog || !open) return () => { };
    const lifetime = new AbortController();
    const list = document.getElementById("music-credits-list");
    const panel = document.getElementById("music-credits-details");
    const tracks = Object.entries(engine.tracks);
    const buttons = new Map();
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    };
    const appendCredit = (node, value, label) => {
      // Preserve supplied attribution text and embedded creator/license links.
      for (const part of String(value).split(/(https?:\/\/[^\s]+)/g)) {
        if (/^https?:\/\//i.test(part)) {
          const link = make("a", "", part);
          link.href = part;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.setAttribute("aria-label", `${label}: ${part} (opens in a new tab)`);
          node.append(link);
        } else node.append(document.createTextNode(part));
      }
    };
    function showCredits(id) {
      const index = tracks.findIndex(([key]) => key === id);
      if (index < 0) return;
      const track = engine.tracks[id];
      buttons.forEach((button, key) => button.setAttribute("aria-pressed", String(key === id)));
      const catalog = make("p", "credits-kicker", `${String(index + 1).padStart(2, "0")} / ${track.sectionTitle}`);
      const title = make("h3", "credits-track-title", track.title || "Recording credits");
      title.id = "credits-track-title";
      const known = [track.title, track.composer, track.performer, track.source, track.license, track.attribution].some(Boolean);
      panel.replaceChildren(catalog);
      if (!known) {
        title.textContent = "Credits coming soon.";
        panel.append(title, make("p", "credits-empty", "Soundtrack information for this record has not been supplied yet."));
      } else {
        if (/filename/i.test(track.metadataNote || "") && track.title) panel.append(make("p", "credits-provisional", "Provisional title · supplied filename"));
        panel.append(title);
        if (track.composer) {
          const composer = make("p", "credits-composer");
          appendCredit(composer, track.composer, "Composer");
          panel.append(composer);
        }
        const details = make("dl", "credits-metadata");
        for (const [label, value] of Object.entries({ "Performer / recording artist": track.performer, "Recording source": track.source, License: track.license, Attribution: track.attribution })) {
          if (!value) continue;
          const description = make("dd");
          appendCredit(description, value, label);
          details.append(make("dt", "", label), description);
        }
        if (details.childElementCount) panel.append(details);
        if (![track.title, track.composer, track.performer, track.source, track.license, track.attribution].every(Boolean) || /verification/i.test(track.metadataNote || "")) {
          panel.append(make("p", "credits-note", "Recording details pending verification."));
        }
        if (track.metadataNote && !/^(Work identified from the supplied filename|Soundtrack and credits not yet supplied)/.test(track.metadataNote)) {
          panel.append(make("p", "credits-note", track.metadataNote));
        }
      }
      dialog.querySelector(".credits-body").scrollTop = 0;
    }
    tracks.forEach(([id, track], index) => {
      const button = make("button", "credits-section");
      button.type = "button";
      button.dataset.creditsSection = id;
      button.setAttribute("aria-controls", panel.id);
      button.setAttribute("aria-pressed", "false");
      const number = make("span", "credits-number", String(index + 1).padStart(2, "0"));
      number.setAttribute("aria-hidden", "true");
      button.append(number, make("span", "", track.sectionTitle));
      button.addEventListener("click", () => showCredits(id), { signal: lifetime.signal });
      buttons.set(id, button);
      list.append(button);
    });
    let opener = open;
    let backdropStart = false;
    const outside = (event) => {
      const rect = dialog.getBoundingClientRect();
      return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    };
    open.hidden = false;
    open.addEventListener("click", (event) => {
      opener = event.currentTarget;
      // This is read-only access to the player: credits selection is entirely local.
      showCredits(buttons.has(engine.section) ? engine.section : "home");
      document.documentElement.classList.add("music-credits-open");
      dialog.showModal();
      const selected = list.querySelector('[aria-pressed="true"]');
      list.scrollLeft = Math.max(0, selected.offsetLeft - list.offsetLeft - 12);
    }, { signal: lifetime.signal });
    document.getElementById("music-credits-close").addEventListener("click", () => dialog.close(), { signal: lifetime.signal });
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll('button:not(:disabled), a[href]')];
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }, { signal: lifetime.signal });
    dialog.addEventListener("pointerdown", (event) => { backdropStart = event.target === dialog && outside(event); }, { signal: lifetime.signal });
    dialog.addEventListener("pointerup", (event) => {
      if (backdropStart && event.target === dialog && outside(event)) dialog.close();
      backdropStart = false;
    }, { signal: lifetime.signal });
    // Native dialog provides focus containment and Escape behavior.
    dialog.addEventListener("close", () => {
      document.documentElement.classList.remove("music-credits-open");
      (opener?.isConnected ? opener : open).focus({ preventScroll: true });
    }, { signal: lifetime.signal });
    return () => {
      lifetime.abort();
      if (dialog.open) dialog.close();
      document.documentElement.classList.remove("music-credits-open");
    };
  }

  async function initialize() {
    await Promise.all(["audio-engine.js", "index.js", "detail.js", "detail-exp.js"].map(loadScript));
    const engine = window.portorioAudio;
    let disposePage = () => { };
    let disposeControls = () => { };
    let disposeCredits = () => { };
    let disposePlayer = () => { };
    let navigation = 0;
    let request;
    let current = new URL(location.href);
    const templates = new Map();
    const stylesheetSets = new Map();
    const pageKey = (url) => isDetail(url) ? "detail" : isExperience(url) ? "experience" : "home";
    // Both detail pages share one stylesheet set.
    const styleKey = (key) => key === "home" ? "home" : "detail";
    stylesheetSets.set(styleKey(pageKey(current)), [...document.querySelectorAll('link[rel="stylesheet"]')].filter((link) => !sharedStyles.test(link.href)));

    // Detail page → detail page (e.g. Technovision → Proculus): the back link
    // returns the way you came ("← Technovision") instead of to the record.
    // Arriving from the home page (or a fresh load) starts over.
    const trail = [];
    const isDetailPage = (url) => isDetail(url) || isExperience(url);
    const samePage = (a, b) => a.pathname === b.pathname && a.search === b.search;
    function followTrail(from, to) {
      if (!isDetailPage(from) || !isDetailPage(to)) { trail.length = 0; return; }
      if (samePage(from, to)) return;
      const top = trail.at(-1);
      if (top && samePage(new URL(top.url), to)) trail.pop();
      else trail.push({ url: from.href, title: document.querySelector("h1")?.textContent.trim() || "Back" });
    }
    function showTrail() {
      const top = trail.at(-1);
      const back = document.querySelector(".back-button");
      const label = back?.querySelector(".back-label");
      if (!top || !label) return;
      back.href = top.url;
      label.textContent = top.title;
    }

    function mount() {
      const here = new URL(location.href);
      if (isDetail(here)) {
        engine.select("projects");
        window.mountPortorioDetail();
        disposePage = () => { };
      } else if (isExperience(here)) {
        engine.select(here.searchParams.has("study") ? "studies" : "experience");
        window.mountPortorioExperience();
        disposePage = () => { };
      } else disposePage = window.mountPortorioHome();
      showTrail();
      disposePlayer = mountFooterPlayer(engine, { eject: ejectToCrate });
      disposeControls = mountControls(engine);
      disposeCredits = mountCredits(engine);
      syncThemeToggles();
    }
    // Eject from a detail page: return to this record in the crate (the
    // background record glides back), then run the home page's normal eject.
    async function ejectToCrate() {
      const section = engine.section;
      await navigate(new URL(`index.html#${section}`, base));
      if (!isHome(current) || location.hash !== `#${section}`) return;
      document.querySelector(".footer-player [data-eject]")?.click();
    }
    async function navigate(url, push = true) {
      const token = ++navigation;
      request?.abort();
      if (isHome(url) && isHome(current)) {
        if (push) history.pushState(null, "", url);
        current = url;
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        return;
      }
      const key = pageKey(url);
      try {
        let template = templates.get(key);
        if (!template) {
          request = new AbortController();
          const response = await fetch(new URL(pageFiles[key], base), { signal: request.signal });
          if (!response.ok) throw new Error(`Page HTTP ${response.status}`);
          template = new DOMParser().parseFromString(await response.text(), "text/html");
          if (token !== navigation) return;
          templates.set(key, template);
        }
        const styles = styleKey(key);
        if (!stylesheetSets.has(styles)) {
          const links = [...template.querySelectorAll('link[rel="stylesheet"]')].filter((link) => !sharedStyles.test(link.getAttribute("href")));
          const loaded = links.map((original) => {
            const link = original.cloneNode(true);
            link.href = new URL(original.getAttribute("href"), base);
            link.media = "not all";
            return {
              link, ready: new Promise((resolve, reject) => {
                link.onload = resolve;
                link.onerror = () => { link.remove(); reject(new Error("Stylesheet unavailable")); };
                document.head.append(link);
              })
            };
          });
          await Promise.all(loaded.map((item) => item.ready));
          if (stylesheetSets.has(styles)) loaded.forEach((item) => item.link.remove());
          else stylesheetSets.set(styles, loaded.map((item) => item.link));
        }
        if (token !== navigation) return;
        const body = document.importNode(template.body, true);
        body.querySelectorAll("script").forEach((script) => script.remove());
        const swap = () => {
          disposeCredits();
          disposeControls();
          disposePlayer();
          disposePage();
          if (push) history.pushState(null, "", url);
          followTrail(current, url);
          current = url;
          for (const [name, links] of stylesheetSets) links.forEach((link) => { link.media = name === styles ? "all" : "not all"; });
          document.body.replaceWith(body);
          document.title = template.title;
          const description = document.querySelector('meta[name="description"]');
          if (description) description.content = template.querySelector('meta[name="description"]')?.content || "";
          mount();
          window.scrollTo({ top: 0, behavior: "instant" });
        };
        // Desktop: the background record glides between the home page (left
        // edge) and a detail page (right edge). Elsewhere the page just swaps.
        const glide = typeof document.startViewTransition === "function" && crateView.matches && !reducedMotion.matches &&
          !document.hidden && document.querySelector(".backdrop-vinyl.is-on");
        const transition = glide ? document.startViewTransition(swap) : null;
        // A skipped animation (e.g. the window resized) still swaps the page.
        transition?.ready.catch(() => { });
        if (transition) await transition.updateCallbackDone;
        else swap();
        const heading = isDetail(url) || isExperience(url) ? document.querySelector("h1") : document.querySelector(".record-panel:not([hidden]) h2");
        heading?.setAttribute("tabindex", "-1");
        heading?.focus({ preventScroll: true });
        await transition?.finished.catch(() => { });
      } catch (error) {
        if (token !== navigation || error.name === "AbortError") return;
        // Keep the live audio and current page; offer a deliberate full reload.
        console.warn("PortoRIO navigation failed:", error.message);
        let notice = document.getElementById("navigation-error");
        if (!notice) {
          notice = document.createElement("p");
          notice.id = "navigation-error";
          notice.className = "navigation-error";
          notice.setAttribute("role", "alert");
          document.body.prepend(notice);
        }
        const link = document.createElement("a");
        link.href = url;
        link.dataset.reload = "true";
        link.textContent = "Open with a full page load";
        notice.replaceChildren("Could not load this page. ", link);
      }
    }
    document.addEventListener("click", (event) => {
      const anchor = event.target.closest("a[href]");
      if (!anchor || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || anchor.download || anchor.dataset.reload || (anchor.target && anchor.target !== "_self")) return;
      const url = new URL(anchor.href);
      if (url.origin !== location.origin || (!isHome(url) && !isDetail(url) && !isExperience(url))) return;
      if (url.pathname === location.pathname && url.search === location.search && anchor.getAttribute("href").startsWith("#")) {
        navigation++;
        request?.abort();
        return;
      }
      event.preventDefault();
      void navigate(url);
    });
    window.addEventListener("popstate", () => void navigate(new URL(location.href), false));
    window.addEventListener("hashchange", () => {
      const next = new URL(location.href);
      if (pageKey(next) === pageKey(current)) current = next;
    });
    window.addEventListener("pagehide", (event) => {
      if (event.persisted) engine.stop();
      else { disposeCredits(); disposeControls(); disposePlayer(); disposePage(); engine.destroy(); }
    });
    mount();
  }
  void initialize().catch((error) => console.warn("PortoRIO enhancement unavailable:", error));
})();
