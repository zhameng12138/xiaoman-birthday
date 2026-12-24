(function () {
  "use strict";

  const DEFAULT_CONFIG = window.BIRTHDAY_CONFIG || {};
  const FALLBACK_DATE = { year: 2027, month: 1, day: 8 };
  const CONFETTI_PALETTE = [
    "#72b5a4",
    "#d28ca0",
    "#8c9dcc",
    "#dfc077",
    "#dfb18e",
    "#aaa8d0"
  ];
  const STAR_PATH = "M32 5 L39.5 23.5 L59 25 L44 38 L48.6 57 L32 47 L15.4 57 L20 38 L5 25 L24.5 23.5 Z";
  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const IS_PREVIEW = new URLSearchParams(window.location.search).has("preview");

  function isPlainObject(value) {
    return Boolean(value) && Object.prototype.toString.call(value) === "[object Object]";
  }

  function cloneDeep(value) {
    if (Array.isArray(value)) return value.map(cloneDeep);
    if (isPlainObject(value)) {
      const output = {};
      Object.keys(value).forEach(function (key) {
        output[key] = cloneDeep(value[key]);
      });
      return output;
    }
    return value;
  }

  function deepMerge(base, override) {
    if (!isPlainObject(base) || !isPlainObject(override)) return cloneDeep(override);
    const output = cloneDeep(base);
    Object.keys(override).forEach(function (key) {
      if (isPlainObject(output[key]) && isPlainObject(override[key])) {
        output[key] = deepMerge(output[key], override[key]);
      } else {
        output[key] = cloneDeep(override[key]);
      }
    });
    return output;
  }

  function readSavedConfig() {
    try {
      const raw = window.localStorage.getItem("birthdaySurpriseConfig");
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  const config = deepMerge(DEFAULT_CONFIG, readSavedConfig() || {});
  window.BIRTHDAY_CONFIG = config;

  if (window.gsap) {
    gsap.registerPlugin(ScrollToPlugin, Draggable, InertiaPlugin);
    if (window.CustomEase) gsap.registerPlugin(CustomEase);
    gsap.defaults({ duration: 0.6, ease: "power2.out" });
  }

  const appState = {
    currentScene: 1,
    sceneCount: 5,
    calendarSceneActive: false,
    calendarLastSecond: null,
    calendarInitialized: false,
    ageNavigating: false
  };

  let stageElement = null;
  let sceneElements = [];
  let sceneTabs = [];
  let sceneScrollTween = null;
  let envelopeController = null;
  let notesController = null;
  let wishController = null;
  let ageController = null;
  let fireworksController = null;
  let calendarController = null;

  function getValue(path) {
    return String(path)
      .split(".")
      .reduce(function (value, key) {
        return value && value[key] !== undefined ? value[key] : undefined;
      }, config);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function pad(value, width) {
    return String(Math.max(0, Number(value) || 0)).padStart(width || 2, "0");
  }

  function hydrateTemplate(value) {
    return String(value === undefined || value === null ? "" : value).replace(
      /\{(name|nickname|age)\}/g,
      function (match, key) {
        if (key === "name") return String(config.birthdayPerson || "");
        if (key === "nickname") return String(config.nickname || config.birthdayPerson || "");
        if (key === "age") return String(config.birthdayAge || 0);
        return match;
      }
    );
  }

  function parseBirthday(value) {
    const match = String(value || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!match) return Object.assign({}, FALLBACK_DATE);
    const parts = {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3])
    };
    if (!parts.month || parts.month > 12 || !parts.day || parts.day > 31) {
      return Object.assign({}, FALLBACK_DATE);
    }
    return parts;
  }

  const birthday = parseBirthday(config.birthdayDate);

  function formatDate(parts) {
    return parts.year + " . " + pad(parts.month) + " . " + pad(parts.day);
  }

  function birthdayInfo(now) {
    const isBirthday =
      now.getMonth() + 1 === birthday.month && now.getDate() === birthday.day;
    let target = new Date(now.getFullYear(), birthday.month - 1, birthday.day, 0, 0, 0);
    if (isBirthday) {
      target = new Date(now.getFullYear(), birthday.month - 1, birthday.day, 0, 0, 0);
    } else if (target.getTime() <= now.getTime()) {
      target = new Date(now.getFullYear() + 1, birthday.month - 1, birthday.day, 0, 0, 0);
    }
    return { isBirthday: isBirthday, target: target };
  }

  function applyBindings() {
    const info = birthdayInfo(new Date());
    const nextDisplay = info.isBirthday
      ? "今天 · " + pad(birthday.month) + "." + pad(birthday.day)
      : formatDate({
          year: info.target.getFullYear(),
          month: birthday.month,
          day: birthday.day
        });

    document.querySelectorAll("[data-bind]").forEach(function (element) {
      const key = element.getAttribute("data-bind");
      const value = key === "nextBirthdayDisplay" ? nextDisplay : getValue(key);
      if (value !== undefined && value !== null && typeof value !== "object") {
        element.textContent = hydrateTemplate(value);
      }
    });
    document.title = hydrateTemplate(config.siteTitle || "Birthday Surprise");
  }

  function rng(seed) {
    let state = seed >>> 0;
    return function () {
      state += 0x6d2b79f5;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createSvgStar(className) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("aria-hidden", "true");
    if (className) svg.setAttribute("class", className);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", STAR_PATH);
    svg.append(path);
    return svg;
  }

  /* Ambient confetti */
  function setupConfetti() {
    const canvas = document.getElementById("confetti-canvas");
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const random = rng(20261222);
    let width = 1;
    let height = 1;
    let frameId = 0;
    let lastTime = 0;
    let particles = [];

    function targetCount() {
      if (width < 560) return 14;
      if (width < 960) return 20;
      return 28;
    }

    function createParticle(initial) {
      const strip = random() < 0.26;
      return {
        x: random() * width,
        y: initial ? random() * height : -24,
        width: strip ? 2.5 + random() * 2.5 : 4 + random() * 4.5,
        height: strip ? 8 + random() * 8 : 4 + random() * 4.5,
        color: CONFETTI_PALETTE[Math.floor(random() * CONFETTI_PALETTE.length)],
        alpha: 0.27 + random() * 0.3,
        rotation: random() * Math.PI * 2,
        spin: (random() - 0.5) * 0.00028,
        velocityY: 5 + random() * 7,
        velocityX: (random() - 0.5) * 4,
        sway: 8 + random() * 14,
        phase: random() * Math.PI * 2,
        phaseSpeed: 0.00025 + random() * 0.00028
      };
    }

    function paint() {
      context.clearRect(0, 0, width, height);
      particles.forEach(function (particle) {
        const drawX = particle.x + Math.sin(particle.phase) * particle.sway;
        context.save();
        context.translate(drawX, particle.y);
        context.rotate(particle.rotation);
        context.globalAlpha = particle.alpha;
        context.fillStyle = particle.color;
        context.fillRect(-particle.width / 2, -particle.height / 2, particle.width, particle.height);
        context.restore();
      });
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = targetCount();
      while (particles.length < count) particles.push(createParticle(true));
      particles = particles.slice(0, count);
      paint();
    }

    function tick(now) {
      const delta = Math.min(34, Math.max(0, now - lastTime));
      lastTime = now;
      particles.forEach(function (particle) {
        particle.y += particle.velocityY * (delta / 1000);
        particle.x += particle.velocityX * (delta / 1000);
        particle.phase += particle.phaseSpeed * delta;
        particle.rotation += particle.spin * delta;
        if (particle.y > height + 26) {
          particle.y = -24;
          particle.x = random() * width;
        }
        if (particle.x > width + 28) particle.x = -24;
        if (particle.x < -28) particle.x = width + 24;
      });
      paint();
      frameId = window.requestAnimationFrame(tick);
    }

    resize();
    if (prefersReducedMotion) return;
    lastTime = performance.now();
    frameId = window.requestAnimationFrame(tick);
    window.addEventListener("resize", function () {
      window.cancelAnimationFrame(frameId);
      resize();
      lastTime = performance.now();
      frameId = window.requestAnimationFrame(tick);
    });
  }

  function setupImageSlots() {
    document.querySelectorAll(".image-slot[data-src-key]").forEach(function (slot) {
      const image = slot.querySelector("img");
      if (!image) return;
      const source = getValue(slot.getAttribute("data-src-key"));
      const alt = getValue(slot.getAttribute("data-alt-key"));
      image.alt = hydrateTemplate(alt || "");
      image.addEventListener("load", function () {
        slot.classList.add("has-image");
      });
      image.addEventListener("error", function () {
        slot.classList.remove("has-image");
      });
      if (source) image.src = source;
    });
  }

  function setupMusic() {
    const button = document.getElementById("music-toggle");
    const label = document.getElementById("music-label");
    const status = document.getElementById("music-status");
    const audio = document.getElementById("birthday-audio");
    if (!button || !label || !audio) return;
    const music = config.backgroundMusic || {};
    const enabled = Boolean(music.enabled && music.src);
    audio.volume = clamp(Number(music.volume) || 0.65, 0, 1);
    if (music.src) audio.src = music.src;

    function setState(isPlaying) {
      button.setAttribute("aria-pressed", isPlaying ? "true" : "false");
      label.textContent = isPlaying ? "音乐 · 开" : "音乐 · 关";
    }

    if (!enabled) {
      label.textContent = "音乐 · 待配置";
      button.setAttribute("aria-pressed", "false");
    }

    button.addEventListener("click", function () {
      if (!enabled) {
        if (status) status.textContent = "请先放入音乐文件，并在内容编辑页启用。";
        return;
      }
      if (audio.paused) {
        audio.play().then(
          function () {
            setState(true);
            if (status) status.textContent = "";
          },
          function () {
            if (status) status.textContent = "浏览器阻止了播放，请再点一次音乐按钮。";
          }
        );
      } else {
        audio.pause();
        setState(false);
      }
    });

    audio.addEventListener("ended", function () {
      setState(false);
    });
    audio.addEventListener("error", function () {
      label.textContent = "音乐 · 文件缺失";
      if (status) status.textContent = "请检查 backgroundMusic.src 指向的音频文件。";
    });
  }

  /* 01 Envelope — GSAP set/quick drag + 3D extraction timeline */
  function setupLegacyEnvelope() {
    const scene = document.getElementById("scene-1");
    const card = document.getElementById("envelope-card");
    const stack = document.getElementById("envelope-stack");
    const object = document.getElementById("envelope-object");
    if (!scene || !card || !stack || !object) return { reset: function () {} };
    const inserts = Array.prototype.slice.call(object.querySelectorAll(".envelope-insert"));
    let dragging = false;
    let finished = false;
    let startY = 0;
    let pull = 0;
    let moved = false;
    let timeline = null;

    function setBaseTilt() {
      gsap.set(object, {
        transformPerspective: 1150,
        rotationX: 7,
        rotationY: -9,
        rotationZ: -1
      });
      gsap.set(stack, { transformPerspective: 1150, rotationX: 0, rotationY: 0, rotationZ: 0 });
    }

    function setPull(nextPull) {
      pull = clamp(nextPull, 0, 300);
      const amount = pull / 300;
      gsap.set(stack, {
        y: -pull,
        z: amount * 46,
        rotationX: -10 * amount,
        rotationY: 13 * amount,
        rotationZ: -4 * amount
      });
      gsap.set(object, { rotationY: -9 + 3.5 * amount });
    }

    function finish() {
      if (finished) return;
      finished = true;
      dragging = false;
      card.classList.remove("is-dragging");
      scene.classList.add("is-extracted");
      if (prefersReducedMotion) {
        if (typeof window.__birthdayGoToScene === "function") window.__birthdayGoToScene(2, "auto");
        return;
      }
      gsap.killTweensOf([stack, object, inserts]);
      timeline = gsap.timeline({ defaults: { overwrite: "auto" } });
      timeline
        .to(
          stack,
          {
            y: -312,
            z: 118,
            rotationX: -10,
            rotationY: 16,
            rotationZ: -4,
            duration: 0.68,
            ease: "power3.inOut"
          },
          0
        )
        .to(
          inserts[0],
          { x: 14, y: -22, rotationZ: 8, duration: 0.52, ease: "power2.out" },
          0.08
        )
        .to(
          inserts[1],
          { x: -16, y: -12, rotationZ: -7, duration: 0.52, ease: "power2.out" },
          0.12
        )
        .to(
          object,
          { rotationX: 12, rotationY: 4, rotationZ: 1, duration: 0.68, ease: "power2.inOut" },
          0
        )
        .call(function () {
          if (typeof window.__birthdayGoToScene === "function") {
            window.__birthdayGoToScene(2);
          }
        }, null, 0.76);
    }

    function cancelDrag() {
      dragging = false;
      card.classList.remove("is-dragging");
      gsap.to(stack, {
        y: 0,
        z: 0,
        rotationX: 0,
        rotationY: 0,
        rotationZ: 0,
        duration: 0.85,
        ease: "elastic.out(1,0.52)",
        overwrite: "auto"
      });
      gsap.to(object, { rotationX: 7, rotationY: -9, rotationZ: -1, duration: 0.7, ease: "power3.out", overwrite: "auto" });
      gsap.to(inserts, { x: 0, y: 0, rotationZ: 0, duration: 0.5, ease: "power3.out", overwrite: "auto" });
    }

    card.addEventListener("pointerdown", function (event) {
      if (finished) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      dragging = true;
      moved = false;
      startY = event.clientY;
      card.classList.add("is-dragging");
      try {
        card.setPointerCapture(event.pointerId);
      } catch (error) {
        // Pointer move still works while the cursor remains over the card.
      }
    });

    card.addEventListener("pointermove", function (event) {
      if (!dragging) return;
      const deltaY = event.clientY - startY;
      if (Math.abs(deltaY) > 4) moved = true;
      setPull(-deltaY);
    });

    function endDrag(event) {
      if (!dragging) return;
      dragging = false;
      card.classList.remove("is-dragging");
      if (card.hasPointerCapture && card.hasPointerCapture(event.pointerId)) {
        card.releasePointerCapture(event.pointerId);
      }
      if (!moved || pull > 118) {
        finish();
      } else {
        cancelDrag();
      }
    }

    card.addEventListener("pointerup", endDrag);
    card.addEventListener("pointercancel", endDrag);
    card.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        finish();
      }
    });

    setBaseTilt();

    return {
      reset: function () {
        finished = false;
        dragging = false;
        moved = false;
        pull = 0;
        if (timeline) timeline.kill();
        gsap.killTweensOf([stack, object, inserts]);
        scene.classList.remove("is-extracted");
        card.classList.remove("is-dragging");
        gsap.set(stack, { y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0 });
        gsap.set(inserts, { clearProps: "transform" });
        setBaseTilt();
      }
    };
  }

  /* 02 Greeting card + paper sticky notes with GSAP 3D hover/pass-through */
  function setupLegacyStickyNotes() {
    const scene = document.getElementById("scene-2");
    const grid = document.getElementById("sticky-grid");
    const card = document.getElementById("greeting-card");
    if (!scene || !grid || !card) return { open: function () {}, reset: function () {} };

    const leftFold = card.querySelector(".card-fold--left");
    const rightFold = card.querySelector(".card-fold--right");
    const backgrounds = ["#eff7f4", "#fbf0f3", "#f1f3fa", "#fbf5e5", "#fbf1e8", "#f4f1f8"];
    const starColors = ["#7bb8a7", "#d392a7", "#93a3d0", "#dfbf72", "#dfb18e", "#aba8d2"];
    const phrases = Array.isArray(getValue("greetingCard.stickyNotePhrases"))
      ? getValue("greetingCard.stickyNotePhrases")
      : ["开心", "被爱", "自由", "发光", "好运"];
    const count = clamp(Number(getValue("greetingCard.stickyNoteCount")) || 40, 8, 80);
    const records = [];
    const random = rng(4048);
    let openTimeline = null;
    let passing = false;

    grid.textContent = "";

    function baseTransform() {
      return {
        z: 0,
        rotationX: 0,
        rotationY: 0,
        scale: 1,
        boxShadow: "0 1px 1px rgba(30,35,45,.07), 0 8px 16px rgba(30,35,45,.075)"
      };
    }

    function liftNote(record) {
      if (passing) return;
      if (prefersReducedMotion) {
        gsap.set(record.note, {
          x: record.base.x + 5,
          y: record.base.y - 24,
          z: 48,
          rotationX: 20,
          rotationY: record.base.rotationY + 7,
          rotation: record.base.rotation + 4,
          scale: 0.94,
          boxShadow: "0 22px 34px rgba(30,35,45,.13)"
        });
        gsap.set(record.star, { y: 6, scale: 1.18, rotation: 8, opacity: 1 });
        return;
      }
      gsap.to(record.note, {
        x: record.base.x + 5,
        y: record.base.y - 24,
        z: 48,
        rotationX: 20,
        rotationY: record.base.rotationY + 7,
        rotation: record.base.rotation + 4,
        scale: 0.94,
        boxShadow: "0 22px 34px rgba(30,35,45,.13)",
        duration: 0.42,
        ease: "power3.out",
        overwrite: "auto"
      });
      gsap.to(record.star, {
        y: 6,
        scale: 1.18,
        rotation: 8,
        opacity: 1,
        duration: 0.42,
        ease: "power3.out",
        overwrite: "auto"
      });
    }

    function lowerNote(record) {
      if (passing) return;
      if (prefersReducedMotion) {
        gsap.set(record.note, Object.assign({}, baseTransform(), record.base));
        gsap.set(record.star, { y: 10, scale: 0.82, rotation: -14, opacity: 0.5 });
        return;
      }
      gsap.to(record.note, {
        x: record.base.x,
        y: record.base.y,
        z: 0,
        rotationX: 0,
        rotationY: record.base.rotationY,
        rotation: record.base.rotation,
        scale: record.base.scale,
        boxShadow: "0 1px 1px rgba(30,35,45,.07), 0 8px 16px rgba(30,35,45,.075)",
        duration: 0.48,
        ease: "power3.out",
        overwrite: "auto"
      });
      gsap.to(record.star, {
        y: 10,
        scale: 0.82,
        rotation: -14,
        opacity: 0.5,
        duration: 0.4,
        ease: "power2.out",
        overwrite: "auto"
      });
    }

    function resetRecord(record) {
      gsap.killTweensOf([record.note, record.star]);
      record.wrap.classList.remove("is-passing", "is-lifted");
      gsap.set(record.note, Object.assign({}, baseTransform(), record.base, { opacity: 1 }));
      gsap.set(record.star, { y: 10, scale: 0.82, rotation: -14, opacity: 0.5 });
    }

    function passThrough(record) {
      if (passing) return;
      passing = true;
      record.wrap.classList.add("is-passing", "is-lifted");
      scene.classList.add("is-passing");
      if (prefersReducedMotion) {
        if (typeof window.__birthdayGoToScene === "function") window.__birthdayGoToScene(3, "auto");
        window.setTimeout(function () {
          resetRecord(record);
          scene.classList.remove("is-passing");
          passing = false;
        }, 180);
        return;
      }
      const timeline = gsap.timeline();
      timeline
        .to(
          record.note,
          {
            x: record.base.x + 5,
            y: record.base.y - 30,
            z: 56,
            rotationX: 22,
            rotationY: record.base.rotationY + 7,
            rotation: record.base.rotation + 5,
            scale: 0.94,
            duration: 0.25,
            ease: "power2.out",
            overwrite: "auto"
          },
          0
        )
        .to(record.star, { y: 5, scale: 1.22, opacity: 1, rotation: 9, duration: 0.25, overwrite: "auto" }, 0)
        .to(
          record.note,
          {
            x: record.base.x - 46,
            y: record.base.y - 130,
            z: 420,
            rotation: record.base.rotation + 8,
            scale: 8.6,
            opacity: 0,
            duration: 0.72,
            ease: "power3.in",
            overwrite: "auto"
          },
          0.18
        )
        .to(card, { scale: 1.05, opacity: 0.42, duration: 0.7, ease: "power2.in" }, 0.1)
        .to(record.star, { scale: 2.2, opacity: 0, duration: 0.35, ease: "power2.in" }, 0.2)
        .call(function () {
          if (typeof window.__birthdayGoToScene === "function") {
            window.__birthdayGoToScene(3);
          }
        }, null, 0.82)
        .call(function () {
          resetRecord(record);
          gsap.to(card, { scale: 1, opacity: 1, duration: 0.45, ease: "power2.out", overwrite: "auto" });
          scene.classList.remove("is-passing");
          passing = false;
        }, null, 1.5);
    }

    for (let index = 0; index < count; index += 1) {
      const wrap = document.createElement("div");
      wrap.className = "note-wrap";
      const star = document.createElement("div");
      star.className = "note-star";
      star.style.setProperty("--star-color", starColors[index % starColors.length]);
      star.append(createSvgStar());

      const button = document.createElement("button");
      button.type = "button";
      button.className = "sticky-note";
      const phrase = String(phrases[index % phrases.length] || "幸运");
      button.textContent = phrase;
      button.style.setProperty("--note-bg", backgrounds[index % backgrounds.length]);
      button.setAttribute("aria-label", "掀开便利贴：" + phrase);

      wrap.append(star, button);
      grid.append(wrap);

      const base = {
        x: (random() - 0.5) * 9,
        y: (random() - 0.5) * 8,
        rotation: (random() - 0.5) * 7,
        rotationY: (random() - 0.5) * 9,
        scale: 0.955 + random() * 0.06
      };
      const record = { wrap: wrap, note: button, star: star, base: base };
      records.push(record);

      gsap.set(button, {
        x: base.x,
        y: base.y,
        z: 0,
        rotation: base.rotation,
        rotationX: 0,
        rotationY: base.rotationY,
        scale: base.scale,
        transformPerspective: 680,
        transformOrigin: "50% 82%"
      });
      gsap.set(star, { y: 10, scale: 0.82, rotation: -14, opacity: 0.5 });

      wrap.addEventListener("pointerenter", function () {
        liftNote(record);
      });
      wrap.addEventListener("pointerleave", function () {
        lowerNote(record);
      });
      button.addEventListener("focus", function () {
        liftNote(record);
      });
      button.addEventListener("blur", function () {
        lowerNote(record);
      });
      button.addEventListener("click", function () {
        passThrough(record);
      });
    }

    gsap.set(card, {
      scale: 0.62,
      rotationX: 10,
      opacity: 0,
      transformPerspective: 1800
    });
    gsap.set([leftFold, rightFold], { opacity: 1, rotationY: 0 });

    function openCard() {
      if (openTimeline) openTimeline.kill();
      scene.classList.add("is-open");
      if (prefersReducedMotion || IS_PREVIEW) {
        gsap.set(card, { scale: 1, rotationX: 0, opacity: 1, transformPerspective: 1800 });
        gsap.set(leftFold, { opacity: 0, rotationY: -108, transformOrigin: "left center" });
        gsap.set(rightFold, { opacity: 0, rotationY: 108, transformOrigin: "right center" });
        records.forEach(function (record) {
          gsap.set(record.note, Object.assign({}, baseTransform(), record.base, { opacity: 1 }));
          gsap.set(record.star, { y: 10, scale: 0.82, rotation: -14, opacity: 0.5 });
        });
        return;
      }
      openTimeline = gsap.timeline({ defaults: { overwrite: "auto" } });
      openTimeline
        .set(card, { transformPerspective: 1800 })
        .to(card, { scale: 1, rotationX: 0, opacity: 1, duration: 0.95, ease: "expo.out" }, 0)
        .to(
          leftFold,
          { rotationY: -108, opacity: 0, duration: 0.86, ease: "power3.inOut", transformOrigin: "left center" },
          0.22
        )
        .to(
          rightFold,
          { rotationY: 108, opacity: 0, duration: 0.86, ease: "power3.inOut", transformOrigin: "right center" },
          0.22
        )
        .add(function () {
          const notes = records.map(function (record) {
            return record.note;
          });
          gsap.fromTo(
            notes,
            {
              opacity: 0,
              y: function (index) {
                return records[index].base.y + 16;
              },
              rotationX: -22
            },
            {
              opacity: 1,
              y: function (index) {
                return records[index].base.y;
              },
              rotationX: 0,
              duration: 0.42,
              stagger: { each: 0.011, from: "random" },
              ease: "back.out(1.35)",
              overwrite: "auto"
            }
          );
        }, 0.45);
    }

    return {
      open: openCard,
      reset: function () {
        passing = false;
        if (openTimeline) openTimeline.kill();
        scene.classList.remove("is-open", "is-passing");
        gsap.killTweensOf([card, leftFold, rightFold]);
        gsap.set(card, { scale: 0.62, rotationX: 10, opacity: 0, transformPerspective: 1800 });
        gsap.set(leftFold, { rotationY: 0, opacity: 1, transformOrigin: "left center" });
        gsap.set(rightFold, { rotationY: 0, opacity: 1, transformOrigin: "right center" });
        records.forEach(resetRecord);
      }
    };
  }

  /* 03 Hanging wishes — GSAP Draggable + Inertia */
  function setupLegacyWishRack() {
    const area = document.getElementById("wish-hanging-area");
    if (!area) return { enter: function () {} };
    const items = Array.isArray(getValue("hangingWishes.items")) ? getValue("hangingWishes.items") : [];
    const accentMap = {
      mint: "#79b7a6",
      rose: "#d18fa3",
      blue: "#98a5cf",
      gold: "#e1c176",
      peach: "#e5c2a2"
    };
    const stringLengths = [82, 112, 88, 126, 96, 108];
    const initialAngles = [0.04, -0.026, 0.028, -0.045, 0.022, -0.032];
    const pivotElements = [];
    area.textContent = "";

    items.forEach(function (item, index) {
      const pivot = document.createElement("div");
      pivot.className = "wish-pivot";
      pivot.style.setProperty("--string-length", stringLengths[index % stringLengths.length] + "px");
      pivot.style.setProperty("--wish-accent", accentMap[item.accent] || accentMap.blue);

      const string = document.createElement("span");
      string.className = "wish-string";
      string.setAttribute("aria-hidden", "true");
      const clip = document.createElement("span");
      clip.className = "wish-clip";
      clip.setAttribute("aria-hidden", "true");

      const card = document.createElement("button");
      card.type = "button";
      card.className = "wish-card";
      card.setAttribute("aria-label", "拖拽祝福卡：" + String(item.text || ""));
      const copy = document.createElement("p");
      copy.textContent = String(item.text || "");
      card.append(copy, createSvgStar("wish-card-star"));

      pivot.append(string, clip, card);
      area.append(pivot);
      pivotElements.push({ pivot: pivot, card: card, string: string, index: index });

      gsap.set(pivot, {
        transformPerspective: 900,
        transformOrigin: "50% 0%",
        rotation: 0
      });

      if (window.Draggable) {
        Draggable.create(pivot, {
          type: "rotation",
          trigger: card,
          inertia: !prefersReducedMotion,
          bounds: { minRotation: -62, maxRotation: 62 },
          dragResistance: 0.08,
          throwResistance: 2200,
          onPressInit: function () {
            gsap.killTweensOf(pivot);
          },
          onDrag: function () {
            const rotation = gsap.getProperty(pivot, "rotation");
            const progress = rotation / 62;
            gsap.to(card, {
              rotationY: progress * 16,
              rotationX: Math.abs(progress) * 5,
              z: Math.abs(progress) * 20,
              duration: 0.22,
              ease: "power2.out",
              overwrite: "auto"
            });
            gsap.to(string, { rotationY: progress * 8, duration: 0.22, overwrite: "auto" });
          },
          onThrowUpdate: function () {
            const rotation = gsap.getProperty(pivot, "rotation");
            const progress = rotation / 62;
            gsap.to(card, {
              rotationY: progress * 14,
              rotationX: Math.abs(progress) * 4,
              z: Math.abs(progress) * 16,
              duration: 0.18,
              overwrite: "auto"
            });
          },
          onRelease: function () {
            if (prefersReducedMotion) {
              gsap.to(pivot, { rotation: 0, duration: 0.25, ease: "power2.out" });
            }
            gsap.to(card, {
              rotationY: 0,
              rotationX: 0,
              z: 0,
              duration: 0.8,
              ease: "elastic.out(1,0.48)",
              overwrite: "auto"
            });
            gsap.to(string, { rotationY: 0, duration: 0.7, overwrite: "auto" });
          }
        });
      }
    });

    return {
      enter: function () {
        if (prefersReducedMotion) {
          pivotElements.forEach(function (item) {
            gsap.set(item.pivot, { rotation: 0 });
          });
          return;
        }
        pivotElements.forEach(function (item, index) {
          gsap.fromTo(
            item.pivot,
            { rotation: initialAngles[index % initialAngles.length] },
            {
              rotation: 0,
              duration: 1.25,
              ease: "elastic.out(1,0.52)",
              delay: index * 0.045,
              overwrite: "auto"
            }
          );
        });
      }
    };
  }

  /* 04 Age bar — GSAP tween + transform-driven handle + 3D Polaroid reveal */
  /* Final page 03: hanging twine cards with soft collage bottoms */
  function setupWishRack() {
    const area = document.getElementById("wish-hanging-area");
    if (!area) return { enter: function () {}, setActive: function () {}, reset: function () {} };

    const items = Array.isArray(getValue("hangingWishes.items")) ? getValue("hangingWishes.items") : [];
    const THEME_ORDER = ["peach", "mint", "blue", "gold", "rose"];
    const THEMES = {
      peach: {
        strip: "#EE6B5B",
        bg: "#F8F3D4",
        svg:
          '<rect width="152" height="132" fill="#F8F3D4"/>' +
          '<polygon points="0,0 102,0 82,78 0,62" fill="#A9DFCA" opacity="0.9"/>' +
          '<polygon points="88,18 152,10 152,96 72,82" fill="#E69B38" opacity="0.88"/>' +
          '<circle cx="38" cy="112" r="46" fill="#E7D8A0"/>' +
          '<polygon points="62,64 138,78 122,132 48,132" fill="#F3E5D0" opacity="0.92"/>' +
          '<rect x="28" y="34" width="6" height="14" rx="1" transform="rotate(-24 28 34)" fill="#F1C93B"/>' +
          '<rect x="92" y="18" width="5" height="12" rx="1" transform="rotate(32 92 18)" fill="#FFFFFF" opacity="0.8"/>' +
          '<rect x="48" y="88" width="12" height="5" rx="1" transform="rotate(15 48 88)" fill="#A9DFCA"/>'
      },
      mint: {
        strip: "#7FC774",
        bg: "#C5E8CA",
        svg:
          '<rect width="152" height="132" fill="#C5E8CA"/>' +
          '<circle cx="36" cy="24" r="52" fill="#B6E1D0"/>' +
          '<polygon points="60,0 152,0 152,86 48,72" fill="#D2E8A2" opacity="0.9"/>' +
          '<circle cx="116" cy="108" r="56" fill="#F7E591" opacity="0.9"/>' +
          '<polygon points="0,58 76,68 62,132 0,132" fill="#9FD696"/>' +
          '<rect x="42" y="48" width="14" height="5" rx="1" transform="rotate(-35 42 48)" fill="#F8F1B2"/>' +
          '<rect x="96" y="32" width="10" height="5" rx="1" transform="rotate(28 96 32)" fill="#F6C8D6"/>' +
          '<rect x="22" y="96" width="6" height="14" rx="1" transform="rotate(18 22 96)" fill="#F3F9DF"/>'
      },
      blue: {
        strip: "#4C6FE0",
        bg: "#D4C6EE",
        svg:
          '<rect width="152" height="132" fill="#D4C6EE"/>' +
          '<polygon points="0,0 96,0 74,84 0,68" fill="#7D9CEB"/>' +
          '<polygon points="86,10 152,20 152,132 68,118" fill="#C9A8EA" opacity="0.92"/>' +
          '<polygon points="0,68 66,80 54,132 0,132" fill="#F5DF7D" opacity="0.88"/>' +
          '<polygon points="36,28 118,46 98,124 22,102" fill="#EBD0EC" opacity="0.72"/>' +
          '<rect x="78" y="88" width="16" height="5" rx="1" transform="rotate(-48 78 88)" fill="#4C6FE0"/>' +
          '<rect x="32" y="54" width="12" height="4" rx="1" transform="rotate(35 32 54)" fill="#F9DCE6"/>' +
          '<rect x="112" y="18" width="10" height="4" rx="1" transform="rotate(-12 112 18)" fill="#FFFFFF" opacity="0.8"/>'
      },
      gold: {
        strip: "#F1A249",
        bg: "#F8D5AE",
        svg:
          '<rect width="152" height="132" fill="#F8D5AE"/>' +
          '<polygon points="0,0 88,0 108,76 0,92" fill="#F6C177"/>' +
          '<polygon points="74,0 152,0 152,92 64,74" fill="#F6BEA2" opacity="0.92"/>' +
          '<circle cx="46" cy="108" r="46" fill="#EE9282" opacity="0.88"/>' +
          '<polygon points="56,64 152,48 152,132 68,132" fill="#C5DDA3" opacity="0.86"/>' +
          '<circle cx="88" cy="56" r="28" fill="#F7E484" opacity="0.85"/>' +
          '<rect x="34" y="42" width="12" height="5" rx="1" transform="rotate(32 34 42)" fill="#F9E9A2"/>' +
          '<rect x="116" y="96" width="6" height="12" rx="1" transform="rotate(-20 116 96)" fill="#F4F6EE"/>'
      },
      rose: {
        strip: "#F2B6C6",
        bg: "#D7EDA6",
        svg:
          '<rect width="152" height="132" fill="#D7EDA6"/>' +
          '<polygon points="0,0 104,0 88,68 0,58" fill="#B8E4C0"/>' +
          '<polygon points="84,18 152,8 152,108 76,92" fill="#F7C2CE" opacity="0.95"/>' +
          '<polygon points="0,68 88,60 98,132 0,132" fill="#F4EBD5" opacity="0.92"/>' +
          '<polygon points="58,92 152,84 152,132 48,132" fill="#AED3EE" opacity="0.92"/>' +
          '<rect x="26" y="34" width="10" height="5" rx="1" transform="rotate(-18 26 34)" fill="#F4DF89"/>' +
          '<rect x="110" y="102" width="5" height="12" rx="1" transform="rotate(24 110 102)" fill="#FFFFFF" opacity="0.85"/>' +
          '<rect x="64" y="46" width="12" height="4" rx="1" transform="rotate(42 64 46)" fill="#EE9E9C"/>'
      }
    };
    const initialAngles = [-0.026, 0.018, -0.014, 0.022, -0.019, 0.015];
    const SVG_NS = "http://www.w3.org/2000/svg";
    const records = [];
    const pointer = { x: 0, seen: false };
    const reduced = prefersReducedMotion;
    let sceneActive = false;
    let resizeTimer = 0;

    area.textContent = "";

    function svgNode(tag, attributes) {
      const node = document.createElementNS(SVG_NS, tag);
      Object.keys(attributes || {}).forEach(function (key) {
        node.setAttribute(key, attributes[key]);
      });
      return node;
    }

    function createTwine() {
      const svg = svgNode("svg", {
        "class": "wish-twine",
        viewBox: "0 0 64 190",
        "aria-hidden": "true"
      });
      const left = svgNode("path", {
        "class": "wish-twine-line wish-twine-line--left",
        fill: "none",
        stroke: "#B8A58D",
        "stroke-width": "2.4",
        "stroke-linecap": "round"
      });
      const right = svgNode("path", {
        "class": "wish-twine-line wish-twine-line--right",
        fill: "none",
        stroke: "#C8B69E",
        "stroke-width": "2.1",
        "stroke-linecap": "round"
      });
      const knot = svgNode("g", { "class": "wish-twine-knot" });
      const knotLoop = svgNode("path", {
        d: "M27 33 C23 38 25 47 31 51 C38 46 39 38 34 33",
        fill: "none",
        stroke: "#B8A58D",
        "stroke-width": "2.3",
        "stroke-linecap": "round"
      });
      const knotTail = svgNode("path", {
        d: "M33 34 C40 37 40 45 34 50",
        fill: "none",
        stroke: "#C7B49C",
        "stroke-width": "2",
        "stroke-linecap": "round"
      });
      knot.append(knotLoop, knotTail);
      svg.append(left, right, knot);
      return { svg: svg, left: left, right: right, knot: knot };
    }

    function createCard(item, index, theme) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "wish-card";
      card.setAttribute("aria-label", "拖拽祝福卡：" + String(item.text || ""));
      card.style.setProperty("--wish-strip", theme.strip);
      card.style.setProperty("--wish-bg", theme.bg);

      const top = document.createElement("div");
      top.className = "wish-card-top";
      const copy = document.createElement("p");
      copy.className = "wish-copy";
      copy.textContent = String(item.text || "");
      top.append(copy);

      const strip = document.createElement("div");
      strip.className = "wish-card-strip";
      strip.setAttribute("aria-hidden", "true");
      strip.style.background = theme.strip;

      const bottom = document.createElement("div");
      bottom.className = "wish-card-bottom";
      bottom.setAttribute("aria-hidden", "true");
      bottom.innerHTML = '<svg viewBox="0 0 152 132" preserveAspectRatio="none">' + theme.svg + "</svg>";

      const eyelet = document.createElement("span");
      eyelet.className = "wish-eyelet";
      eyelet.setAttribute("aria-hidden", "true");

      card.append(top, strip, bottom, eyelet);
      return card;
    }

    items.forEach(function (item, index) {
      const theme = THEMES[item.accent] || THEMES[THEME_ORDER[index % THEME_ORDER.length]];
      const pivot = document.createElement("div");
      pivot.className = "wish-pivot";
      const twine = createTwine();
      const card = createCard(item, index, theme);
      pivot.append(twine.svg, card);
      area.append(pivot);

      const record = {
        index: index,
        pivot: pivot,
        card: card,
        twine: twine,
        angle: 0,
        angVel: 0,
        offsetX: 0,
        offsetY: 0,
        velX: 0,
        velY: 0,
        isDragging: false,
        pointerId: null,
        dragStartX: 0,
        dragStartY: 0,
        suppressClick: false,
        torn: false,
        respawnPending: false,
        respawnCall: null,
        cardTop: 0,
        ropeHeight: 180
      };
      records.push(record);

      card.addEventListener("pointerenter", function (event) {
        if (record.torn || record.isDragging || reduced) return;
        const direction = pointer.seen ? (event.clientX - pointer.x >= 0 ? 1 : -1) : (index % 2 ? 1 : -1);
        pointer.x = event.clientX;
        pointer.seen = true;
        record.angVel += direction * 0.026;
      });

      card.addEventListener("pointerdown", function (event) {
        if (record.torn) return;
        event.preventDefault();
        record.isDragging = true;
        record.pointerId = event.pointerId;
        record.dragStartX = event.clientX - record.offsetX;
        record.dragStartY = event.clientY - record.offsetY;
        pivot.classList.add("is-dragging");
        card.classList.add("is-dragging");
        try {
          card.setPointerCapture(event.pointerId);
        } catch (error) {
          // Synthetic events can run without an active pointer capture.
        }
      });

      card.addEventListener("pointermove", function (event) {
        if (!record.isDragging) return;
        const maxPull = Math.min(640, window.innerHeight * 0.68);
        record.offsetX = clamp(event.clientX - record.dragStartX, -340, 340);
        record.offsetY = clamp(event.clientY - record.dragStartY, -76, maxPull);
        record.angle = clamp(record.offsetX * -0.00095, -0.36, 0.36);
        record.angVel = 0;
        updateRecord(record);
      });

      function endDrag(event) {
        if (!record.isDragging) return;
        record.isDragging = false;
        pivot.classList.remove("is-dragging");
        card.classList.remove("is-dragging");
        try {
          if (event && record.pointerId !== null) card.releasePointerCapture(record.pointerId);
        } catch (error) {
          // Ignore capture release on synthetic pointer events.
        }
        record.pointerId = null;
        const moved = Math.hypot(record.offsetX, record.offsetY);
        record.suppressClick = moved > 5;
        window.setTimeout(function () { record.suppressClick = false; }, 90);

        if (reduced) {
          record.offsetX = 0;
          record.offsetY = 0;
          record.velX = 0;
          record.velY = 0;
          record.angle = 0;
          record.angVel = 0;
          updateRecord(record);
          return;
        }

        const tearThreshold = clamp(window.innerHeight * 0.14, 112, 154);
        if (record.offsetY > tearThreshold) {
          tearCard(record);
        } else {
          record.velX = -record.offsetX * 0.14;
          record.velY = -record.offsetY * 0.14;
          record.angVel = clamp(-record.offsetX * 0.0009, -0.09, 0.09);
        }
      }

      card.addEventListener("pointerup", endDrag);
      card.addEventListener("pointercancel", endDrag);
      card.addEventListener("click", function () {
        if (record.suppressClick || record.torn || reduced) return;
        record.angVel += (index % 2 ? 1 : -1) * 0.052;
      });
    });

    function tearCard(record) {
      record.torn = true;
      record.velX = record.offsetX * 0.045 + (record.index % 2 ? 0.7 : -0.7);
      record.velY = Math.max(4.2, record.velY);
      record.angVel = (record.index % 2 ? 1 : -1) * 0.028;
      record.twine.left.style.opacity = "0";
      record.twine.right.style.opacity = "0";
      record.twine.knot.style.opacity = "0";
      record.card.style.pointerEvents = "none";
    }

    function scheduleRespawn(record) {
      if (record.respawnPending) return;
      record.respawnPending = true;
      const restore = function () {
        record.respawnPending = false;
        record.respawnCall = null;
        record.torn = false;
        record.offsetX = 0;
        record.offsetY = 0;
        record.velX = 0;
        record.velY = 0;
        record.angle = reduced ? 0 : (record.index % 2 ? 0.03 : -0.03);
        record.angVel = 0;
        record.twine.left.style.opacity = "1";
        record.twine.right.style.opacity = "1";
        record.twine.knot.style.opacity = "1";
        record.card.style.pointerEvents = "";
        updateRecord(record);
      };
      if (window.gsap && gsap.delayedCall) {
        record.respawnCall = gsap.delayedCall(1.2, restore);
      } else {
        window.setTimeout(restore, 1200);
      }
    }

    function resetRecord(record) {
      if (record.respawnCall) {
        record.respawnCall.kill();
        record.respawnCall = null;
      }
      record.respawnPending = false;
      record.torn = false;
      record.isDragging = false;
      record.pointerId = null;
      record.offsetX = 0;
      record.offsetY = 0;
      record.velX = 0;
      record.velY = 0;
      record.angle = 0;
      record.angVel = 0;
      record.suppressClick = false;
      record.twine.left.style.opacity = "1";
      record.twine.right.style.opacity = "1";
      record.twine.knot.style.opacity = "1";
      record.card.style.pointerEvents = "";
      record.pivot.classList.remove("is-dragging");
      record.card.classList.remove("is-dragging");
      updateRecord(record);
    }

    function measureRecords() {
      records.forEach(function (record) {
        record.cardTop = record.card.offsetTop;
        record.ropeHeight = Math.max(150, record.cardTop + 26);
        record.twine.svg.setAttribute("viewBox", "0 0 64 " + record.ropeHeight);
        record.twine.svg.style.height = record.ropeHeight + "px";
      });
    }

    function updateRecord(record) {
      const ropeEndY = record.ropeHeight - 8 + record.offsetY;
      const endX = 32 + record.offsetX;
      const ctrlX = 32 + record.offsetX * 0.34;
      const leftPath =
        "M 32 0 C " + (17 + record.offsetX * 0.12).toFixed(2) + " " + (ropeEndY * 0.24).toFixed(2) +
        ", " + (18 + record.offsetX * 0.28).toFixed(2) + " " + (ropeEndY * 0.46).toFixed(2) +
        ", " + (32 + record.offsetX * 0.58).toFixed(2) + " " + (ropeEndY * 0.67).toFixed(2) +
        " S " + (ctrlX - 7).toFixed(2) + " " + (ropeEndY - 22).toFixed(2) +
        ", " + (endX - 2).toFixed(2) + " " + ropeEndY.toFixed(2);
      const rightPath =
        "M 34 0 C " + (20 + record.offsetX * 0.12).toFixed(2) + " " + (ropeEndY * 0.24).toFixed(2) +
        ", " + (24 + record.offsetX * 0.28).toFixed(2) + " " + (ropeEndY * 0.45).toFixed(2) +
        ", " + (35 + record.offsetX * 0.56).toFixed(2) + " " + (ropeEndY * 0.66).toFixed(2) +
        " S " + (ctrlX + 6).toFixed(2) + " " + (ropeEndY - 20).toFixed(2) +
        ", " + (endX + 2).toFixed(2) + " " + ropeEndY.toFixed(2);
      record.twine.left.setAttribute("d", leftPath);
      record.twine.right.setAttribute("d", rightPath);
      record.twine.knot.setAttribute("transform", "translate(" + (record.offsetX * 0.08).toFixed(2) + " 0)");

      const progress = clamp(record.offsetX / 260, -1, 1);
      record.pivot.style.transform = "rotate(" + record.angle.toFixed(5) + "rad)";
      record.card.style.transform =
        "translate3d(" + record.offsetX.toFixed(2) + "px," + record.offsetY.toFixed(2) + "px,0) " +
        "rotateY(" + (progress * 5).toFixed(2) + "deg) rotateX(" + (Math.abs(progress) * 2).toFixed(2) + "deg) " +
        "translateZ(" + (Math.abs(progress) * 8).toFixed(2) + "px)";
    }

    function physicsTick(time, deltaTime) {
      if (!sceneActive) return;
      const scale = clamp((Number(deltaTime) || 16.67) / 16.67, 0.35, 2.2);
      records.forEach(function (record) {
        if (record.torn) {
          record.velY += 0.65 * scale;
          record.offsetX += record.velX * scale;
          record.offsetY += record.velY * scale;
          record.angle += record.angVel * scale;
          if (record.offsetY > window.innerHeight * 1.18) scheduleRespawn(record);
        } else if (!record.isDragging) {
          const settled =
            Math.abs(record.angle) < 0.0004 && Math.abs(record.angVel) < 0.0002 &&
            Math.abs(record.offsetX) < 0.03 && Math.abs(record.offsetY) < 0.03 &&
            Math.abs(record.velX) < 0.008 && Math.abs(record.velY) < 0.008;
          if (settled) {
            record.angle = 0;
            record.angVel = 0;
            record.offsetX = 0;
            record.offsetY = 0;
            record.velX = 0;
            record.velY = 0;
          } else {
            const gravityRestore = -0.045 * Math.sin(record.angle);
            record.angVel = (record.angVel + gravityRestore * scale) * Math.pow(0.945, scale);
            record.angle += record.angVel * scale;
            record.velX = (record.velX - record.offsetX * 0.11 * scale) * Math.pow(0.82, scale);
            record.velY = (record.velY - record.offsetY * 0.11 * scale) * Math.pow(0.82, scale);
            record.offsetX += record.velX * scale;
            record.offsetY += record.velY * scale;
          }
        }
        updateRecord(record);
      });
    }

    window.addEventListener("pointermove", function (event) {
      pointer.x = event.clientX;
      pointer.seen = true;
    });
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        measureRecords();
        records.forEach(updateRecord);
      }, 70);
    });

    measureRecords();
    records.forEach(updateRecord);
    if (window.gsap && gsap.ticker) gsap.ticker.add(physicsTick);
    else {
      const loop = function () {
        physicsTick(performance.now(), 16.67);
        window.requestAnimationFrame(loop);
      };
      window.requestAnimationFrame(loop);
    }

    return {
      enter: function () {
        sceneActive = true;
        measureRecords();
        records.forEach(function (record, index) {
          resetRecord(record);
          if (!reduced && !IS_PREVIEW) {
            record.angle = initialAngles[index % initialAngles.length];
            record.angVel = index % 2 ? 0.0018 : -0.0018;
            record.velX = index % 2 ? 0.12 : -0.12;
            updateRecord(record);
          }
        });
      },
      setActive: function (isActive) {
        if (sceneActive === isActive) return;
        sceneActive = isActive;
        if (isActive) measureRecords();
        else records.forEach(resetRecord);
      },
      reset: function () {
        sceneActive = false;
        records.forEach(resetRecord);
      }
    };
  }

  function setupLegacyAgeControl() {
    const scene = document.getElementById("scene-4");
    const visual = scene ? scene.querySelector(".age-visual") : null;
    const rail = scene ? scene.querySelector(".age-rail") : null;
    const bars = document.getElementById("age-bars");
    const range = document.getElementById("age-range");
    const handle = document.getElementById("age-handle");
    const numberOutput = document.getElementById("age-number");
    const stem = document.getElementById("age-stem");
    const polaroid = document.getElementById("polaroid");
    const completeCopy = document.getElementById("age-complete-copy");
    const clickHint = document.getElementById("age-click-hint");
    if (!scene || !visual || !rail || !bars || !range || !handle || !numberOutput || !stem) {
      return { setActive: function () {}, isComplete: function () { return false; } };
    }

    const target = clamp(Number(config.birthdayAge) || 0, 0, 120);
    const state = {
      target: target,
      proxy: { value: 0 },
      tween: null,
      resumeCall: null,
      complete: false,
      active: false,
      bars: [],
      railWidth: 1
    };

    range.min = "0";
    range.max = String(target);
    range.value = "0";
    range.setAttribute("aria-valuemax", String(target));

    const barCount = 31;
    bars.textContent = "";
    for (let index = 0; index < barCount; index += 1) {
      const normalized = (index - (barCount - 1) / 2) / ((barCount - 1) / 2);
      const height = 10 + 54 * Math.exp(-(normalized * normalized) / 0.3);
      const bar = document.createElement("span");
      bar.className = "age-bar";
      bar.style.setProperty("--bar-height", height.toFixed(1) + "px");
      bar.style.setProperty("--bar-active-color", CONFETTI_PALETTE[index % CONFETTI_PALETTE.length]);
      bars.append(bar);
      state.bars.push(bar);
    }

    gsap.set([handle, stem], { xPercent: -50, x: 0 });
    gsap.set(polaroid, {
      opacity: 0,
      y: 38,
      z: -120,
      rotationX: 14,
      rotationY: -12,
      rotation: -5,
      scale: 0.9,
      transformPerspective: 1000
    });
    gsap.set([completeCopy, clickHint], { opacity: 0, y: 10 });

    function refreshMetrics() {
      state.railWidth = Math.max(1, rail.clientWidth || 1);
    }

    const handleX = gsap.quickSetter(handle, "x", "px");
    const stemX = gsap.quickSetter(stem, "x", "px");

    function updateVisual(value) {
      const clamped = clamp(value, 0, target);
      const progress = target > 0 ? clamped / target : 1;
      const x = progress * state.railWidth;
      handleX(x);
      stemX(x);
      visual.style.setProperty("--age-progress", progress.toFixed(4));
      if (!range.matches(":active")) range.value = String(Math.round(clamped));
      numberOutput.textContent = String(Math.round(clamped));
      state.bars.forEach(function (bar, index) {
        bar.classList.toggle("is-active", index / (barCount - 1) <= progress + 0.001);
      });
    }

    function completeAge() {
      if (state.complete) return;
      if (state.tween) state.tween.kill();
      if (state.resumeCall) state.resumeCall.kill();
      state.complete = true;
      state.proxy.value = target;
      range.value = String(target);
      range.disabled = true;
      updateVisual(target);
      scene.classList.add("is-complete");
      if (fireworksController) fireworksController.setComplete(true);

      if (prefersReducedMotion) {
        gsap.set(polaroid, {
          opacity: 1,
          y: 0,
          z: 0,
          rotationX: 0,
          rotationY: 0,
          rotation: -3,
          scale: 1
        });
        gsap.set([completeCopy, clickHint], { opacity: 1, y: 0 });
        return;
      }

      const tl = gsap.timeline();
      tl.to(
        polaroid,
        {
          opacity: 1,
          y: 0,
          z: 0,
          rotationX: 0,
          rotationY: 0,
          rotation: -3,
          scale: 1,
          duration: 1.22,
          ease: "power3.out"
        },
        0
      )
        .to(completeCopy, { opacity: 1, y: 0, duration: 0.55, ease: "power2.out" }, 0.42)
        .to(clickHint, { opacity: 1, y: 0, duration: 0.55, ease: "power2.out" }, 0.66);
    }

    function animateFromCurrent() {
      if (state.complete) return;
      if (state.target === 0) {
        completeAge();
        return;
      }
      if (state.tween) state.tween.kill();
      if (state.resumeCall) state.resumeCall.kill();
      refreshMetrics();
      if (prefersReducedMotion) {
        state.proxy.value = target;
        updateVisual(target);
        completeAge();
        return;
      }
      const startValue = clamp(Number(range.value) || state.proxy.value || 0, 0, target);
      state.proxy.value = startValue;
      const remainingRatio = 1 - startValue / target;
      state.tween = gsap.to(state.proxy, {
        value: target,
        duration: Math.max(0.55, 2.65 * remainingRatio),
        ease: "power3.out",
        onUpdate: function () {
          updateVisual(state.proxy.value);
        },
        onComplete: completeAge
      });
    }

    range.addEventListener("input", function () {
      if (state.complete) return;
      if (state.tween) state.tween.kill();
      if (state.resumeCall) state.resumeCall.kill();
      state.proxy.value = Number(range.value) || 0;
      updateVisual(state.proxy.value);
      if (state.proxy.value >= target) completeAge();
    });

    range.addEventListener("change", function () {
      if (state.complete) return;
      state.proxy.value = Number(range.value) || 0;
      if (state.proxy.value >= target) {
        completeAge();
      } else {
        if (state.resumeCall) state.resumeCall.kill();
        state.resumeCall = gsap.delayedCall(0.65, function () {
          if (state.active && !state.complete) animateFromCurrent();
        });
      }
    });

    window.addEventListener("resize", function () {
      refreshMetrics();
      updateVisual(state.proxy.value);
    });

    refreshMetrics();
    updateVisual(0);

    return {
      setActive: function (isActive) {
        state.active = isActive;
        if (isActive) {
          if (!state.complete) {
            animateFromCurrent();
          } else {
            if (fireworksController) fireworksController.setComplete(true);
            gsap.set(polaroid, {
              opacity: 1,
              y: 0,
              z: 0,
              rotationX: 0,
              rotationY: 0,
              rotation: -3,
              scale: 1
            });
            gsap.set([completeCopy, clickHint], { opacity: 1, y: 0 });
          }
        } else {
          if (state.tween) state.tween.kill();
          if (state.resumeCall) state.resumeCall.kill();
          if (fireworksController) fireworksController.setComplete(false);
        }
      },
      isComplete: function () {
        return state.complete;
      }
    };
  }

  /* Final page 04: one editable age greeting line + auto age ruler */
  function setupAgeControl() {
    const scene = document.getElementById("scene-4");
    const stage = document.getElementById("age-greeting-stage");
    const line = document.getElementById("age-birthday-line");
    const ticksElement = document.getElementById("age-ticks");
    const pin = document.getElementById("age-pin");
    const pinNumber = document.getElementById("age-pin-num");
    const pinTrail = document.getElementById("age-pin-trail");
    if (!scene || !stage || !line || !ticksElement || !pin || !pinNumber || !pinTrail) {
      return { enter: function () {}, reset: function () {}, setActive: function () {}, isComplete: function () { return false; } };
    }

    const targetAge = clamp(Math.round(Number(config.birthdayAge) || 0), 1, 120);
    const maxAge = Math.max(30, targetAge);
    const state = {
      active: false,
      completed: false,
      hasEntered: false,
      targetAge: targetAge,
      maxAge: maxAge,
      ratio: 0,
      vel: 0.035,
      targetRatio: (targetAge - 1) / Math.max(1, maxAge - 1),
      displayedAge: 1,
      rollOffset: 0,
      tickNodes: [],
      stageTween: null
    };

    function refreshText() {
      const template = String(getValue("age.birthdayLine") || "{age}岁生日快乐");
      line.textContent = hydrateTemplate(template);
    }

    function buildTicks() {
      ticksElement.textContent = "";
      state.tickNodes = [];
      for (let index = 1; index <= state.maxAge; index += 1) {
        const tick = document.createElement("span");
        tick.className = "birthday-tick";
        ticksElement.append(tick);
        state.tickNodes.push(tick);
      }
    }

    function renderRuler() {
      const ratio = clamp(state.ratio, 0, 1);
      const tilt = clamp(-state.vel * 2.4, -0.14, 0.14);
      const speed = Math.abs(state.vel);
      pin.style.left = (ratio * 100).toFixed(3) + "%";
      pin.style.transform = "translate(-50%, -68%) rotate(" + tilt.toFixed(4) + "rad)";
      pinTrail.style.opacity = Math.min(0.85, speed * 14).toFixed(2);

      const approxAge = clamp(Math.round(1 + ratio * (state.maxAge - 1)), 1, state.maxAge);
      if (approxAge !== state.displayedAge) {
        state.rollOffset = state.vel >= 0 ? -10 : 10;
        state.displayedAge = approxAge;
        pinNumber.textContent = String(approxAge).padStart(2, "0");
      }
      state.rollOffset *= 0.72;
      const blur = Math.min(3.5, speed * 65);
      pinNumber.style.transform = "translateY(" + state.rollOffset.toFixed(1) + "px)";
      pinNumber.style.filter = blur > 0.25 ? "blur(" + blur.toFixed(1) + "px)" : "none";

      const count = state.tickNodes.length;
      for (let index = 0; index < count; index += 1) {
        const position = count > 1 ? index / (count - 1) : 0;
        const distance = Math.abs(position - ratio);
        const gaussian = Math.exp(-(distance * distance) / (2 * 0.13 * 0.13));
        const tick = state.tickNodes[index];
        tick.style.height = (26 + gaussian * 70).toFixed(1) + "px";
        tick.style.backgroundColor = distance < 0.03 ? "#8a8a93" : "#d7d3cc";
      }
    }

    function finishDial() {
      state.ratio = state.targetRatio;
      state.vel = 0;
      state.displayedAge = state.targetAge;
      state.rollOffset = 0;
      pinNumber.textContent = String(state.targetAge).padStart(2, "0");
      state.completed = true;
      renderRuler();
    }

    function startDial() {
      state.ratio = 0;
      state.vel = 0.035;
      state.displayedAge = 1;
      state.rollOffset = 0;
      pinNumber.textContent = "01";
      state.completed = false;
      renderRuler();
    }

    function rulerTick(time, deltaTime) {
      if (!state.active || state.completed || prefersReducedMotion) return;
      const scale = clamp((Number(deltaTime) || 16.67) / 16.67, 0.35, 2.2);
      const stiffness = 0.042;
      const damping = Math.pow(0.84, scale);
      const force = (state.targetRatio - state.ratio) * stiffness * scale;
      state.vel = (state.vel + force) * damping;
      state.ratio += state.vel * scale;

      renderRuler();
      if (Math.abs(state.targetRatio - state.ratio) < 0.0004 && Math.abs(state.vel) < 0.0014) {
        finishDial();
      }
    }

    function showStageInstant() {
      refreshText();
      if (state.stageTween) {
        state.stageTween.kill();
        state.stageTween = null;
      }
      gsap.set(stage, { opacity: 1, y: 0, scale: 1 });
    }

    function playStage() {
      refreshText();
      if (prefersReducedMotion || IS_PREVIEW) {
        showStageInstant();
        finishDial();
        return;
      }
      if (state.stageTween) state.stageTween.kill();
      gsap.set(stage, { opacity: 0, y: 18, scale: 0.99 });
      state.stageTween = gsap.to(stage, {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.88,
        ease: "power3.out",
        onComplete: function () { state.stageTween = null; }
      });
    }

    refreshText();
    buildTicks();
    if (IS_PREVIEW || prefersReducedMotion) {
      finishDial();
    } else {
      state.ratio = state.targetRatio;
      state.displayedAge = state.targetAge;
      pinNumber.textContent = String(state.targetAge).padStart(2, "0");
      renderRuler();
    }
    if (window.gsap && gsap.ticker) gsap.ticker.add(rulerTick);

    return {
      enter: function () {
        state.active = true;
        state.hasEntered = true;
        if (!state.completed && !prefersReducedMotion && !IS_PREVIEW) startDial();
        else finishDial();
        playStage();
      },
      setActive: function (isActive) {
        state.active = isActive;
        if (isActive) {
          state.hasEntered = true;
          if (!state.completed && !prefersReducedMotion && !IS_PREVIEW) startDial();
          else finishDial();
          playStage();
        } else {
          if (state.stageTween) {
            state.stageTween.kill();
            state.stageTween = null;
          }
          if (!state.completed && state.hasEntered) finishDial();
          gsap.set(stage, { opacity: 1, y: 0, scale: 1 });
        }
      },
      reset: function () {
        state.active = false;
        if (state.stageTween) {
          state.stageTween.kill();
          state.stageTween = null;
        }
        showStageInstant();
        finishDial();
      },
      isComplete: function () {
        return state.active;
      }
    };
  }

  function setupFireworksCanvas() {
    const scene = document.getElementById("scene-4");
    const canvas = document.getElementById("fireworks-canvas");
    if (!scene || !canvas) return { setComplete: function () {}, burstAt: function () {}, moveSpark: function () {} };
    const context = canvas.getContext("2d");
    if (!context) return { setComplete: function () {}, burstAt: function () {}, moveSpark: function () {} };
    const random = rng(24012027);
    let width = 1;
    let height = 1;
    let particles = [];
    let active = false;
    let complete = false;
    let frameId = 0;
    let lastTime = 0;
    let autoBurstClock = 0;

    function resize() {
      const rect = scene.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (prefersReducedMotion && complete) drawStaticFireworks();
    }

    function spawnBurst(x, y, count, small) {
      const amount = count || (small ? 5 : 30);
      const maxSpeed = small ? 64 : 175;
      for (let index = 0; index < amount; index += 1) {
        const angle = random() * Math.PI * 2;
        const speed = (small ? 14 : 36) + random() * maxSpeed;
        const kindRoll = random();
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (small ? 2 : 14),
          gravity: 82 + random() * 25,
          drag: 1.2 + random() * 0.45,
          life: 0,
          maxLife: (small ? 0.5 : 0.95) + random() * 1.0,
          size: (small ? 1.1 : 1.7) + random() * 3.0,
          color: CONFETTI_PALETTE[Math.floor(random() * CONFETTI_PALETTE.length)],
          alpha: 0.48 + random() * 0.34,
          rotation: random() * Math.PI * 2,
          spin: (random() - 0.5) * 6.5,
          kind: kindRoll < 0.2 ? "ring" : kindRoll < 0.58 ? "confetti" : "spark"
        });
      }
      if (particles.length > 460) particles = particles.slice(-460);
    }

    function paint() {
      context.clearRect(0, 0, width, height);
      particles.forEach(function (particle) {
        const lifeRatio = clamp(particle.life / particle.maxLife, 0, 1);
        const alpha = particle.alpha * (1 - lifeRatio);
        if (alpha <= 0.01) return;
        context.save();
        context.globalAlpha = alpha;
        context.strokeStyle = particle.color;
        context.fillStyle = particle.color;
        if (particle.kind === "ring") {
          context.lineWidth = 1.15;
          context.beginPath();
          context.arc(particle.x, particle.y, particle.size * 1.75, 0, Math.PI * 2);
          context.stroke();
        } else if (particle.kind === "confetti") {
          context.translate(particle.x, particle.y);
          context.rotate(particle.rotation);
          context.fillRect(-particle.size, -particle.size * 0.55, particle.size * 2, particle.size * 1.1);
        } else {
          context.lineWidth = Math.max(1, particle.size * 0.65);
          context.beginPath();
          context.moveTo(particle.x - particle.vx * 0.055, particle.y - particle.vy * 0.055);
          context.lineTo(particle.x, particle.y);
          context.stroke();
          context.beginPath();
          context.arc(particle.x, particle.y, particle.size * 0.48, 0, Math.PI * 2);
          context.fill();
        }
        context.restore();
      });
    }

    function drawStaticFireworks() {
      context.clearRect(0, 0, width, height);
      const spots = [
        [width * 0.72, height * 0.32],
        [width * 0.86, height * 0.54],
        [width * 0.6, height * 0.66],
        [width * 0.78, height * 0.2]
      ];
      spots.forEach(function (spot, spotIndex) {
        for (let index = 0; index < 20; index += 1) {
          const angle = (index / 20) * Math.PI * 2 + spotIndex * 0.4;
          const radius = 32 + ((index * 17 + spotIndex * 13) % 78);
          const x = spot[0] + Math.cos(angle) * radius;
          const y = spot[1] + Math.sin(angle) * radius * 0.68;
          const color = CONFETTI_PALETTE[(index + spotIndex) % CONFETTI_PALETTE.length];
          context.save();
          context.globalAlpha = 0.44 + ((index % 4) * 0.08);
          context.fillStyle = color;
          context.strokeStyle = color;
          if (index % 3 === 0) context.strokeRect(x - 3, y - 2, 6, 4);
          else {
            context.beginPath();
            context.arc(x, y, 1.2 + (index % 3), 0, Math.PI * 2);
            context.fill();
          }
          context.restore();
        }
      });
    }

    function tick(now) {
      if (!active || !complete) {
        frameId = 0;
        return;
      }
      const delta = Math.min(0.034, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      autoBurstClock += delta;
      if (autoBurstClock > 0.78) {
        autoBurstClock = 0;
        spawnBurst(width * (0.56 + random() * 0.34), height * (0.2 + random() * 0.5), 26);
      }
      const alive = [];
      particles.forEach(function (particle) {
        particle.life += delta;
        if (particle.life >= particle.maxLife) return;
        const damp = Math.exp(-particle.drag * delta);
        particle.vx *= damp;
        particle.vy = particle.vy * damp + particle.gravity * delta;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.rotation += particle.spin * delta;
        alive.push(particle);
      });
      particles = alive;
      paint();
      frameId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (frameId || !active || !complete || prefersReducedMotion) return;
      lastTime = performance.now();
      frameId = window.requestAnimationFrame(tick);
    }

    function setComplete(nextComplete) {
      complete = Boolean(nextComplete);
      active = complete;
      if (!complete) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
        particles = [];
        context.clearRect(0, 0, width, height);
        return;
      }
      resize();
      if (prefersReducedMotion) {
        drawStaticFireworks();
        return;
      }
      particles = [];
      spawnBurst(width * 0.74, height * 0.38, 42);
      spawnBurst(width * 0.86, height * 0.58, 30);
      startLoop();
    }

    resize();
    window.addEventListener("resize", resize);
    return {
      setComplete: setComplete,
      burstAt: function (x, y, count) {
        if (prefersReducedMotion || !complete) return;
        spawnBurst(x, y, count || 24);
        startLoop();
      },
      moveSpark: function (x, y) {
        if (prefersReducedMotion || !complete) return;
        spawnBurst(x, y, 4, true);
        startLoop();
      }
    };
  }

  /* 05 Tear-off calendar — GSAP 3D paper fall */
  function setupLegacyCalendar() {
    const scene = document.getElementById("scene-5");
    const sheet = document.getElementById("calendar-sheet");
    const fallLayer = document.getElementById("calendar-fall-layer");
    const stage = document.getElementById("calendar-stage");
    const calendarPad = stage ? stage.querySelector(".calendar-pad") : null;
    if (!scene || !sheet || !fallLayer || !stage || !calendarPad) return;

    gsap.set(calendarPad, {
      transformPerspective: 1300,
      rotationX: 6,
      rotationY: -8,
      rotation: -1,
      transformOrigin: "50% 78%"
    });

    function enter() {
      if (prefersReducedMotion || IS_PREVIEW) {
        gsap.set(calendarPad, { rotationX: 2, rotationY: -3, rotation: -1, y: 0, scale: 1, opacity: 1 });
        return;
      }
      gsap.fromTo(
        calendarPad,
        { rotationX: 19, rotationY: -18, y: 28, scale: 0.94, opacity: 0.62 },
        {
          rotationX: 6,
          rotationY: -8,
          rotation: -1,
          y: 0,
          scale: 1,
          opacity: 1,
          duration: 1.05,
          ease: "power3.out",
          overwrite: "auto"
        }
      );
    }

    function tearSheet() {
      if (prefersReducedMotion) return;
      const sheetRect = sheet.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const clone = sheet.cloneNode(true);
      clone.removeAttribute("id");
      clone.querySelectorAll("[id]").forEach(function (element) {
        element.removeAttribute("id");
      });
      clone.classList.add("calendar-falling-sheet");
      clone.style.left = (sheetRect.left - stageRect.left).toFixed(1) + "px";
      clone.style.top = (sheetRect.top - stageRect.top).toFixed(1) + "px";
      clone.style.width = sheetRect.width.toFixed(1) + "px";
      clone.style.height = sheetRect.height.toFixed(1) + "px";
      clone.style.transform = "none";
      fallLayer.append(clone);
      const direction = Math.random() < 0.5 ? -1 : 1;
      gsap.fromTo(
        clone,
        {
          x: 0,
          y: 0,
          z: 0,
          rotationX: 6,
          rotationY: -8,
          rotation: -1,
          opacity: 1,
          filter: "blur(0px)"
        },
        {
          x: direction * (20 + Math.random() * 24),
          y: 396 + Math.random() * 32,
          z: direction * (12 + Math.random() * 24),
          rotationX: 12 + Math.random() * 16,
          rotationY: direction * (12 + Math.random() * 18),
          rotation: direction * (5 + Math.random() * 6),
          opacity: 0,
          filter: "blur(2.4px)",
          duration: 1.38,
          ease: "power2.in",
          transformPerspective: 950,
          transformOrigin: "50% 0%",
          onComplete: function () {
            clone.remove();
          }
        }
      );
    }

    function update(now, allowTear) {
      const info = birthdayInfo(now);
      const grid = document.getElementById("calendar-countdown");
      const todayBlock = document.getElementById("calendar-birthday-today");
      const monthDay = document.getElementById("calendar-month-day");
      const clock = document.getElementById("calendar-clock");
      const nextOutputs = document.querySelectorAll('[data-bind="nextBirthdayDisplay"]');
      if (!grid || !todayBlock) return;
      if (monthDay) monthDay.textContent = pad(birthday.month) + " . " + pad(birthday.day);
      if (clock) clock.textContent = pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());

      if (info.isBirthday) {
        grid.hidden = true;
        todayBlock.hidden = false;
        nextOutputs.forEach(function (output) {
          output.textContent = "今天 · " + pad(birthday.month) + "." + pad(birthday.day);
        });
        appState.calendarLastSecond = now.getSeconds();
        return;
      }

      grid.hidden = false;
      todayBlock.hidden = true;
      const currentSecond = now.getSeconds();
      if (
        allowTear &&
        appState.calendarSceneActive &&
        !IS_PREVIEW &&
        appState.calendarLastSecond !== null &&
        currentSecond !== appState.calendarLastSecond
      ) {
        tearSheet();
      }
      appState.calendarLastSecond = currentSecond;

      const remaining = Math.max(0, info.target.getTime() - now.getTime());
      const values = {
        days: Math.floor(remaining / 86400000),
        hours: Math.floor((remaining % 86400000) / 3600000),
        minutes: Math.floor((remaining % 3600000) / 60000),
        seconds: Math.floor((remaining % 60000) / 1000)
      };
      Object.keys(values).forEach(function (key) {
        const output = document.querySelector('[data-countdown="' + key + '"]');
        if (output) {
          output.textContent = key === "days" ? pad(values[key], values[key] >= 100 ? 3 : 2) : pad(values[key]);
        }
      });

      const nextDisplay = formatDate({
        year: info.target.getFullYear(),
        month: birthday.month,
        day: birthday.day
      });
      nextOutputs.forEach(function (output) {
        output.textContent = nextDisplay;
      });
    }

    appState.calendarInitialized = true;
    update(new Date(), false);
    appState.calendarLastSecond = new Date().getSeconds();
    return { update: update, enter: enter };
  }

  /* Final page 05: hanging paper roll, nine-sheet loop, live tear countdown */
  function setupCalendar() {
    const scene = document.getElementById("scene-5");
    const stack = document.getElementById("calendar-sheet-stack");
    const roller = document.getElementById("calendar-roller");
    const machine = document.getElementById("calendar-machine");
    const tornCounter = document.getElementById("calendar-torn-count");
    const cardIndex = document.getElementById("calendar-card-index");
    if (!scene || !stack || !roller || !machine || !tornCounter || !cardIndex) {
      return { update: function () {}, enter: function () {}, reset: function () {} };
    }

    const DESIGNS = [
      {
        image: "./assets/decorations/calendar/01.jpg",
        styleName: "style-thin",
        windowBg: "rgba(69, 143, 222, .42)",
        border: "rgba(197, 47, 72, .58)",
        ink: "#c52f4b",
        radius: "30px"
      },
      {
        image: "./assets/decorations/calendar/02.jpg",
        styleName: "style-crayon",
        windowBg: "rgba(229, 234, 239, .48)",
        border: "rgba(83, 137, 194, .46)",
        ink: "#3f7fbd",
        radius: "32px"
      },
      {
        image: "./assets/decorations/calendar/03.jpg",
        styleName: "style-brutal",
        windowBg: "rgba(238, 242, 246, .5)",
        border: "rgba(31, 154, 85, .55)",
        ink: "#61ef2c",
        radius: "18px"
      },
      {
        image: "./assets/decorations/calendar/04.jpg",
        styleName: "style-blocky",
        windowBg: "rgba(222, 221, 224, .5)",
        border: "rgba(170, 72, 63, .56)",
        ink: "#b14c43",
        radius: "16px"
      },
      {
        image: "./assets/decorations/calendar/05.jpg",
        styleName: "style-soft",
        windowBg: "rgba(215, 205, 238, .46)",
        border: "rgba(120, 93, 180, .45)",
        ink: "#7559b5",
        radius: "40px"
      },
      {
        image: "./assets/decorations/calendar/06.jpg",
        styleName: "style-rounded",
        windowBg: "rgba(217, 238, 227, .48)",
        border: "rgba(83, 111, 119, .38)",
        ink: "#52636b",
        radius: "40px"
      },
      {
        image: "./assets/decorations/calendar/07.jpg",
        styleName: "style-neon",
        windowBg: "rgba(91, 95, 105, .62)",
        border: "rgba(226, 238, 234, .46)",
        ink: "#65ef2f",
        radius: "14px"
      },
      {
        image: "./assets/decorations/calendar/08.jpg",
        styleName: "style-italic",
        windowBg: "rgba(250, 241, 223, .5)",
        border: "rgba(201, 79, 51, .46)",
        ink: "#c94d35",
        radius: "20px"
      },
      {
        image: "./assets/decorations/calendar/09.jpg",
        styleName: "style-serif",
        windowBg: "rgba(249, 231, 211, .5)",
        border: "rgba(206, 81, 67, .5)",
        ink: "#cb5144",
        radius: "38px"
      }
    ];

    stack.textContent = "";
    const sheetNodes = [];
    const timeNodes = [];

    DESIGNS.forEach(function (design, index) {
      const sheet = document.createElement("div");
      sheet.className = "calendar-sheet-card " + design.styleName;
      sheet.dataset.sheetIndex = String(index);
      sheet.setAttribute("role", "img");
      sheet.setAttribute("aria-label", "Birthday countdown");
      sheet.style.setProperty("--time-bg", design.windowBg);
      sheet.style.setProperty("--time-border", design.border);
      sheet.style.setProperty("--sheet-ink", design.ink);
      sheet.style.setProperty("--time-radius", design.radius);

      const image = document.createElement("img");
      image.className = "calendar-sheet-art";
      image.src = design.image;
      image.alt = "";
      image.draggable = false;

      const liveWindow = document.createElement("div");
      liveWindow.className = "sheet-live-window";
      const liveTime = document.createElement("span");
      liveTime.className = "sheet-live-time";
      liveTime.textContent = "0:00:00";
      liveWindow.append(liveTime);
      sheet.append(image, liveWindow);
      stack.append(sheet);
      sheetNodes.push(sheet);
      timeNodes.push(liveTime);

      if (index === 0) {
        gsap.set(sheet, { autoAlpha: 1, x: 0, y: 0, rotation: 0, scaleY: 1, zIndex: 20 });
        sheet.setAttribute("aria-hidden", "false");
      } else {
        gsap.set(sheet, { autoAlpha: 0, x: 0, y: 0, rotation: 0, scaleY: 1, zIndex: 10 });
        sheet.setAttribute("aria-hidden", "true");
      }
    });

    function parseOverride(value) {
      const cleaned = String(value || "").trim();
      if (!cleaned) return null;
      const parts = cleaned.split(":").map(function (part) { return Number(part); });
      if (parts.some(function (part) { return !Number.isFinite(part) || part < 0; })) return null;
      let days = 0;
      let hours = 0;
      let minutes = 0;
      let seconds = 0;
      if (parts.length === 4) {
        days = Math.floor(parts[0]);
        hours = Math.floor(parts[1]);
        minutes = Math.floor(parts[2]);
        seconds = Math.floor(parts[3]);
      } else if (parts.length === 3) {
        hours = Math.floor(parts[0]);
        minutes = Math.floor(parts[1]);
        seconds = Math.floor(parts[2]);
      } else if (parts.length === 2) {
        minutes = Math.floor(parts[0]);
        seconds = Math.floor(parts[1]);
      } else {
        return null;
      }
      if (hours > 23 || minutes > 59 || seconds > 59) return null;
      return (((days * 24 + hours) * 60 + minutes) * 60) + seconds;
    }

    const state = {
      current: 0,
      torn: 1,
      lastSecond: new Date().getSeconds(),
      transitioning: false,
      isDragging: false,
      drag: null,
      timeline: null,
      overrideTotal: parseOverride(getValue("calendar.countdownOverride")),
      overrideStartedAt: Date.now()
    };

    function formatCountdown(remainingMs) {
      const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      return hours + ":" + pad(minutes) + ":" + pad(seconds);
    }

    function remainingAt(now) {
      if (state.overrideTotal !== null) {
        const elapsed = Math.max(0, Math.floor((Date.now() - state.overrideStartedAt) / 1000));
        return Math.max(0, state.overrideTotal - elapsed) * 1000;
      }
      const info = birthdayInfo(now);
      return Math.max(0, info.target.getTime() - now.getTime());
    }

    function updateCounter() {
      tornCounter.textContent = pad(state.torn);
      cardIndex.textContent = (state.current + 1) + " / " + DESIGNS.length;
    }

    function updateCountdown(now) {
      const text = formatCountdown(remainingAt(now));
      timeNodes.forEach(function (node) {
        node.textContent = text;
      });
      sheetNodes[state.current].setAttribute("aria-label", "Birthday countdown " + text);
      return text;
    }

    function tearNext(fromPull) {
      if (state.transitioning || sheetNodes.length < 2) return false;
      state.transitioning = true;
      const oldSheet = sheetNodes[state.current];
      const nextIndex = (state.current + 1) % sheetNodes.length;
      const nextSheet = sheetNodes[nextIndex];
      if (state.timeline) state.timeline.kill();

      gsap.set(oldSheet, { zIndex: 20 });
      gsap.set(nextSheet, {
        autoAlpha: 0,
        x: 0,
        y: -34,
        rotation: 0,
        scaleY: 0,
        zIndex: 18,
        transformOrigin: "top center"
      });

      const timeline = gsap.timeline({
        defaults: { overwrite: "auto" },
        onComplete: function () {
          gsap.set(oldSheet, { autoAlpha: 0, x: 0, y: 0, rotation: 0, scaleY: 1, zIndex: 10 });
          gsap.set(nextSheet, { autoAlpha: 1, x: 0, y: 0, rotation: 0, scaleY: 1, zIndex: 20 });
          oldSheet.setAttribute("aria-hidden", "true");
          nextSheet.setAttribute("aria-hidden", "false");
          state.current = nextIndex;
          state.torn += 1;
          state.transitioning = false;
          state.timeline = null;
          updateCounter();
          updateCountdown(new Date());
        }
      });

      timeline
        .to(roller, { rotation: 8, duration: 0.32, ease: "power2.out" }, 0)
        .to(nextSheet, {
          autoAlpha: 1,
          scaleY: 1,
          y: 0,
          duration: 0.56,
          ease: "back.out(1.16)"
        }, 0.25)
        .to(roller, { rotation: 0, duration: 0.52, ease: "elastic.out(1, 0.55)" }, 0.3);

      if (fromPull) {
        timeline.to(oldSheet, {
          x: 38,
          y: 660,
          rotation: 13,
          opacity: 0,
          duration: 0.64,
          ease: "power2.in"
        }, 0.02);
      } else {
        timeline
          .to(oldSheet, { rotation: 2.4, y: 14, duration: 0.2, ease: "power2.inOut" }, 0)
          .to(oldSheet, {
            x: 38,
            y: 660,
            rotation: 13,
            opacity: 0,
            duration: 0.64,
            ease: "power2.in"
          }, 0.2);
      }
      timeline.to({}, { duration: 0.16 }, 0.82);
      state.timeline = timeline;
      return true;
    }

    sheetNodes.forEach(function (sheet) {
      sheet.addEventListener("pointerdown", function (event) {
        if (sheet !== sheetNodes[state.current] || state.transitioning) return;
        event.preventDefault();
        state.isDragging = true;
        state.drag = {
          sheet: sheet,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          dx: 0,
          dy: 0
        };
        sheet.classList.add("is-dragging");
        try {
          sheet.setPointerCapture(event.pointerId);
        } catch (error) {
          // Synthetic events can run without active pointer capture.
        }
      });

      sheet.addEventListener("pointermove", function (event) {
        if (!state.isDragging || !state.drag || state.drag.sheet !== sheet) return;
        state.drag.dx = clamp(event.clientX - state.drag.startX, -48, 48);
        state.drag.dy = clamp(event.clientY - state.drag.startY, -8, 150);
        gsap.set(sheet, {
          x: state.drag.dx * 0.34,
          y: state.drag.dy * 0.76,
          rotation: state.drag.dy * 0.022 + state.drag.dx * 0.012,
          overwrite: "auto"
        });
        gsap.set(roller, { rotation: state.drag.dy * 0.035, overwrite: "auto" });
      });

      function endDrag(event) {
        if (!state.isDragging || !state.drag || state.drag.sheet !== sheet) return;
        sheet.classList.remove("is-dragging");
        try {
          if (event && state.drag.pointerId !== null) sheet.releasePointerCapture(state.drag.pointerId);
        } catch (error) {
          // Ignore capture release on synthetic pointer events.
        }
        const drag = state.drag;
        state.drag = null;
        state.isDragging = false;
        if (drag.dy > 52 || drag.dx > 42 || drag.dx < -42) {
          tearNext(true);
        } else {
          gsap.to(sheet, { x: 0, y: 0, rotation: 0, duration: 0.56, ease: "elastic.out(1, 0.55)", overwrite: "auto" });
          gsap.to(roller, { rotation: 0, duration: 0.5, ease: "elastic.out(1, 0.58)", overwrite: "auto" });
        }
      }

      sheet.addEventListener("pointerup", endDrag);
      sheet.addEventListener("pointercancel", endDrag);
    });

    function update(now, allowTear) {
      const text = updateCountdown(now || new Date());
      const currentSecond = (now || new Date()).getSeconds();
      if (
        allowTear &&
        appState.calendarSceneActive &&
        !IS_PREVIEW &&
        !prefersReducedMotion &&
        !state.isDragging &&
        !state.transitioning &&
        state.lastSecond !== currentSecond
      ) {
        tearNext(false);
      }
      state.lastSecond = currentSecond;
      return text;
    }

    function enter() {
      state.overrideStartedAt = Date.now();
      update(new Date(), false);
      if (prefersReducedMotion || IS_PREVIEW) {
        gsap.set(machine, { rotationX: 0, y: 0, scale: 1, opacity: 1 });
        gsap.set(sheetNodes[state.current], { y: 0, scaleY: 1, opacity: 1 });
        gsap.set(roller, { rotation: 0 });
        return;
      }
      gsap.fromTo(
        machine,
        { rotationX: 7, y: 24, scale: 0.96, opacity: 0.72 },
        {
          rotationX: 0,
          y: 0,
          scale: 1,
          opacity: 1,
          duration: 0.95,
          ease: "power3.out",
          transformPerspective: 1200,
          transformOrigin: "50% 0%",
          overwrite: "auto"
        }
      );
      gsap.fromTo(
        sheetNodes[state.current],
        { y: -26, scaleY: 0.86, opacity: 0.38 },
        { y: 0, scaleY: 1, opacity: 1, duration: 0.78, ease: "back.out(1.12)", overwrite: "auto" }
      );
      gsap.fromTo(
        roller,
        { rotation: -4 },
        { rotation: 0, duration: 0.88, ease: "elastic.out(1, 0.55)", overwrite: "auto" }
      );
    }

    function reset() {
      if (state.timeline) {
        state.timeline.kill();
        state.timeline = null;
      }
      state.transitioning = false;
      state.isDragging = false;
      state.drag = null;
      gsap.set(machine, { rotationX: 0, y: 0, scale: 1, opacity: 1 });
      gsap.set(roller, { rotation: 0 });
      gsap.set(sheetNodes[state.current], { x: 0, y: 0, rotation: 0, scaleY: 1, autoAlpha: 1 });
    }

    updateCounter();
    update(new Date(), false);
    return { update: update, enter: enter, reset: reset };
  }

  /* Approved page 02: 60-piece physical post-it wall */
  function setupLegacyWallStickyNotes() {
    const scene = document.getElementById("scene-2");
    const grid = document.getElementById("sticky-grid");
    const namePlate = document.getElementById("name-plate");
    if (!scene || !grid || !namePlate) return { open: function () {}, reset: function () {} };

    const COLORS = ["#8EC6AE", "#F0A1B7", "#EC8E76", "#F7DF8A", "#B9DCEB"];
    const CAKE_SVG = '<svg viewBox="0 0 80 80" fill="none" stroke="#5e5651" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 45 H62 V65 Q62 69 58 69 H22 Q18 69 18 65 Z" fill="#F7DF8A" fill-opacity=".55"/><path d="M18 50 C26 45 32 55 40 50 S54 45 62 50"/><path d="M25 39 V30 M40 38 V27 M55 39 V30"/><path d="M25 25 C22 22 22 19 25 16 C28 19 28 22 25 25 Z" fill="#EC8E76" stroke="#EC8E76"/><path d="M40 22 C37 19 37 16 40 13 C43 16 43 19 40 22 Z" fill="#EC8E76" stroke="#EC8E76"/><path d="M55 25 C52 22 52 19 55 16 C58 19 58 22 55 25 Z" fill="#EC8E76" stroke="#EC8E76"/></svg>';
    const STAR_SVG = '<svg viewBox="0 0 80 80" fill="none" stroke="#5e5651" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M40 12 L47 32 L68 33 L51 46 L57 67 L40 55 L23 67 L29 46 L12 33 L33 32 Z" fill="#F7DF8A" fill-opacity=".42"/><path d="M64 17 l4 4 M17 59 l4 4 M63 61 l3 3" stroke="#EC8E76" stroke-width="2"/></svg>';

    const phrases = Array.isArray(getValue("greetingCard.stickyNotePhrases"))
      ? getValue("greetingCard.stickyNotePhrases")
      : ["开心", "被爱", "自由", "发光", "好运"];
    const count = clamp(Number(getValue("greetingCard.stickyNoteCount")) || 60, 20, 80);
    const random = rng(6060);
    const records = [];
    const nameStars = Array.prototype.slice.call(namePlate.querySelectorAll(".name-star"));
    const nameWaves = Array.prototype.slice.call(namePlate.querySelectorAll(".name-wave"));
    const nameConfetti = Array.prototype.slice.call(namePlate.querySelectorAll(".name-confetti"));
    const nameDecor = nameWaves.concat(nameConfetti);
    const pointer = { x: -9999, y: -9999, has: false };
    let active = false;
    let openTimeline = null;
    let breathingTweens = [];
    let loopId = 0;
    let lastTime = 0;
    let pointerMeasureDirty = true;
    const softSpring = window.CustomEase ? CustomEase.create("postitSoftSpring", "0.22,1,0.36,1") : "power3.out";
    const cardPop = window.CustomEase ? CustomEase.create("postitCardPop", "0.34,1.56,0.64,1") : "back.out(1.7)";

    grid.textContent = "";

    for (let index = 0; index < count; index += 1) {
      const col = index % 10;
      const row = Math.floor(index / 10);
      const distance = Math.hypot(col - 4.5, row - 2.5);
      const delay = distance * 0.028;
      const hasEgg = index % 3 === 1;
      const eggKind = Math.floor(index / 3) % 3;

      const slot = document.createElement("div");
      slot.className = "postit-slot";

      const shadow = document.createElement("div");
      shadow.className = "postit-shadow";
      shadow.setAttribute("aria-hidden", "true");

      const egg = document.createElement("div");
      egg.className = "postit-egg";
      egg.setAttribute("aria-hidden", "true");
      if (hasEgg) {
        if (eggKind === 0) {
          const doodle = document.createElement("span");
          doodle.className = "egg-doodle";
          doodle.innerHTML = CAKE_SVG;
          egg.append(doodle);
        } else if (eggKind === 1) {
          const phrase = document.createElement("span");
          phrase.className = "egg-text";
          phrase.textContent = String(phrases[Math.floor(index / 3) % phrases.length] || "生日快乐");
          egg.append(phrase);
        } else {
          const doodle = document.createElement("span");
          doodle.className = "egg-doodle";
          doodle.innerHTML = STAR_SVG;
          egg.append(doodle);
        }
      }

      const note = document.createElement("button");
      note.type = "button";
      note.className = "postit";
      note.setAttribute("aria-label", hasEgg ? "掀开便利贴，查看藏在下面的祝福" : "掀开便利贴");
      note.setAttribute("aria-pressed", "false");
      const curl = document.createElement("span");
      curl.className = "postit-curl";
      curl.setAttribute("aria-hidden", "true");
      note.append(curl);

      const color = COLORS[(index + row * 2 + Math.floor(random() * 3)) % COLORS.length];
      note.style.setProperty("--postit-color", color);

      slot.append(shadow, egg, note);
      grid.append(slot);

      const record = {
        slot: slot,
        note: note,
        shadow: shadow,
        egg: egg,
        curl: curl,
        hasEgg: hasEgg,
        delay: delay,
        baseX: (random() - 0.5) * 8,
        baseY: (random() - 0.5) * 8,
        baseRotation: (random() - 0.5) * 5.6,
        lift: 0,
        target: 0,
        hovered: false,
        focus: false,
        pinned: false,
        tilt: 0,
        centerX: 0,
        centerY: 0,
        zSet: false
      };
      records.push(record);

      gsap.set(slot, { x: record.baseX, y: record.baseY, rotation: record.baseRotation });
      applyRecord(record, 0);

      note.addEventListener("pointerenter", function (event) {
        record.hovered = true;
        updatePointerFromEvent(event);
        ensurePhysicsLoop();
      });
      note.addEventListener("pointerleave", function () {
        record.hovered = false;
        ensurePhysicsLoop();
      });
      note.addEventListener("focus", function () {
        record.focus = true;
        ensurePhysicsLoop();
      });
      note.addEventListener("blur", function () {
        record.focus = false;
        ensurePhysicsLoop();
      });
      note.addEventListener("click", function () {
        record.pinned = !record.pinned;
        note.setAttribute("aria-pressed", record.pinned ? "true" : "false");
        ensurePhysicsLoop();
      });
    }

    function applyRecord(record, lift) {
      const l = clamp(lift, 0, 1);
      const tilt = record.tilt * 10 * l;
      record.note.style.transform =
        "translate3d(0," + (-4 * l).toFixed(2) + "px," + (18 * l).toFixed(2) + "px) " +
        "rotateX(" + (55 * l).toFixed(2) + "deg) rotateY(" + tilt.toFixed(2) + "deg) " +
        "scale(" + (1 + 0.022 * l).toFixed(4) + ")";
      record.shadow.style.transform =
        "translate3d(0," + (5 + 17 * l).toFixed(2) + "px,-8px) scale(" + (1 + 0.12 * l).toFixed(4) + ")";
      record.shadow.style.opacity = (0.3 - 0.14 * l).toFixed(3);
      record.curl.style.transform = "scale(" + (1 + 0.62 * l).toFixed(3) + ") rotate(" + (8 * l).toFixed(2) + "deg)";
      record.egg.style.opacity = clamp((l - 0.08) / 0.66, 0, 1).toFixed(3);
      record.egg.style.transform =
        "translateY(" + (8 - 8 * l).toFixed(2) + "px) scale(" + (0.94 + 0.06 * l).toFixed(4) + ")";
      const shouldRaise = l > 0.035;
      if (shouldRaise !== record.zSet) {
        record.zSet = shouldRaise;
        record.slot.style.zIndex = shouldRaise ? "10" : "";
      }
    }

    function updatePointerFromEvent(event) {
      const rect = scene.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.has = true;
    }

    scene.addEventListener("pointermove", function (event) {
      if (!active) return;
      updatePointerFromEvent(event);
      ensurePhysicsLoop();
    });
    scene.addEventListener("pointerleave", function () {
      pointer.has = false;
      ensurePhysicsLoop();
    });

    function measureCenters() {
      if (!active) return;
      const sceneRect = scene.getBoundingClientRect();
      records.forEach(function (record) {
        const rect = record.slot.getBoundingClientRect();
        record.centerX = rect.left - sceneRect.left + rect.width / 2;
        record.centerY = rect.top - sceneRect.top + rect.height / 2;
      });
      pointerMeasureDirty = false;
    }

    function ensurePhysicsLoop() {
      if (!active || loopId) return;
      lastTime = performance.now();
      loopId = window.requestAnimationFrame(physicsTick);
    }

    function physicsTick(now) {
      if (!active) {
        loopId = 0;
        return;
      }
      const delta = Math.min(34, Math.max(8, now - lastTime));
      lastTime = now;
      const damping = prefersReducedMotion ? 1 : 1 - Math.pow(1 - 0.14, delta / 16.667);
      const radius = clamp(scene.clientWidth * 0.115, 155, 235);
      let moving = false;

      records.forEach(function (record) {
        let direct = record.hovered || record.focus || record.pinned ? 1 : 0;
        let near = 0;
        if (pointer.has) {
          const dx = pointer.x - record.centerX;
          const dy = pointer.y - record.centerY;
          const distance = Math.hypot(dx, dy);
          if (distance < radius) {
            near = Math.pow(1 - distance / radius, 1.55) * 0.58;
          }
          if (record.hovered || distance < Math.max(78, scene.clientWidth * 0.056)) {
            record.tilt = clamp(dx / 78, -1, 1);
          }
        }
        if (prefersReducedMotion) near = 0;
        record.target = Math.max(direct, near);
        const difference = record.target - record.lift;
        if (Math.abs(difference) > 0.001) {
          record.lift += difference * damping;
          if (Math.abs(record.target - record.lift) < 0.001) record.lift = record.target;
          moving = true;
        } else {
          record.lift = record.target;
        }
        applyRecord(record, record.lift);
      });

      if (moving) loopId = window.requestAnimationFrame(physicsTick);
      else loopId = 0;
    }

    function killBreathing() {
      breathingTweens.forEach(function (tween) {
        tween.kill();
      });
      breathingTweens = [];
    }

    function resetNotes() {
      records.forEach(function (record) {
        gsap.killTweensOf(record.slot);
        record.lift = 0;
        record.target = 0;
        record.hovered = false;
        record.focus = false;
        record.pinned = false;
        record.tilt = 0;
        record.note.setAttribute("aria-pressed", "false");
        applyRecord(record, 0);
        gsap.set(record.slot, {
          x: record.baseX,
          y: record.baseY,
          rotation: record.baseRotation,
          scale: 1,
          opacity: 1
        });
      });
    }

    function openWall() {
      if (openTimeline) openTimeline.kill();
      killBreathing();
      active = true;
      pointer.has = false;
      pointerMeasureDirty = true;
      resetNotes();

      gsap.set(namePlate, { xPercent: -50, yPercent: -50, scale: 0.75, rotation: -2, opacity: 0 });
      gsap.set(nameStars, { scale: 0, opacity: 0, rotation: function (i) { return i % 2 === 0 ? -24 : 24; } });
      gsap.set(nameDecor, { scale: 0, opacity: 0 });

      window.requestAnimationFrame(function () {
        measureCenters();
        window.setTimeout(measureCenters, 320);
      });

      if (prefersReducedMotion || IS_PREVIEW) {
        gsap.set(namePlate, { xPercent: -50, yPercent: -50, scale: 1, rotation: 0, opacity: 1 });
        gsap.set(nameStars, { scale: 1, opacity: 1, rotation: 0 });
        gsap.set(nameDecor, { scale: 1, opacity: 1 });
        return;
      }

      records.forEach(function (record) {
        gsap.set(record.slot, {
          x: record.baseX,
          y: record.baseY,
          rotation: record.baseRotation,
          scale: 0.6,
          opacity: 0
        });
        gsap.to(record.slot, {
          scale: 1,
          opacity: 1,
          duration: 0.5,
          delay: record.delay,
          ease: softSpring,
          overwrite: "auto"
        });
      });

      const maxDelay = records.reduce(function (max, record) {
        return Math.max(max, record.delay);
      }, 0);
      const nameDelay = maxDelay * 0.62 + 0.08;
      openTimeline = gsap.timeline({ delay: nameDelay });
      openTimeline
        .to(namePlate, { opacity: 1, scale: 1, rotation: 0, duration: 0.6, ease: cardPop })
        .to(
          nameStars,
          { opacity: 1, scale: 1, rotation: 0, duration: 0.48, ease: "back.out(1.8)", stagger: { each: 0.055, from: "random" } },
          0.18
        )
        .to(nameDecor, { opacity: 1, scale: 1, duration: 0.42, ease: "back.out(1.6)", stagger: 0.028 }, 0.2)
        .call(function () {
          breathingTweens.push(
            gsap.to(nameStars, {
              y: "+=4",
              rotation: "+=5",
              duration: 3.8,
              repeat: -1,
              yoyo: true,
              ease: "sine.inOut",
              stagger: { each: 0.2, from: "random" }
            }),
            gsap.to(nameDecor, {
              x: "+=3",
              y: "-=3",
              duration: 4.2,
              repeat: -1,
              yoyo: true,
              ease: "sine.inOut",
              stagger: 0.16
            })
          );
        }, 0.72);
    }

    return {
      open: openWall,
      reset: function () {
        active = false;
        pointer.has = false;
        if (openTimeline) {
          openTimeline.kill();
          openTimeline = null;
        }
        killBreathing();
        if (loopId) {
          window.cancelAnimationFrame(loopId);
          loopId = 0;
        }
        resetNotes();
        gsap.killTweensOf(namePlate);
        gsap.set(namePlate, { xPercent: -50, yPercent: -50, opacity: 0, scale: 0.75, rotation: -2 });
        gsap.set(nameStars, { opacity: 0, scale: 0 });
        gsap.set(nameDecor, { opacity: 0, scale: 0 });
      }
    };
  }

  /* Approved final page 02: pixelated gradient wall + PNG reveal */
  function setupStickyNotes() {
    const scene = document.getElementById("scene-2");
    const grid = document.getElementById("sticky-grid");
    const nameUnderlay = document.getElementById("name-underlay");
    const artwork = document.getElementById("center-artwork");
    const burstLayer = document.getElementById("notes-burst");
    if (!scene || !grid || !nameUnderlay || !artwork || !burstLayer) {
      return { open: function () {}, reset: function () {} };
    }

    const PALETTES = [
      { grad: "linear-gradient(135deg,#b8c4f0 0%,#c8dcf3 52%,#efb8c9 100%)", border: "#667cd1", shard: "#b9c6ef" },
      { grad: "linear-gradient(135deg,#88cfcd 0%,#b8e1d7 56%,#d7e8df 100%)", border: "#d5a5b2", shard: "#91d0cb" },
      { grad: "linear-gradient(140deg,#9dcee6 0%,#bde4e5 55%,#9cc6e1 100%)", border: "#d8a5ac", shard: "#a5d2e7" },
      { grad: "linear-gradient(145deg,#91c6a1 0%,#b8d693 55%,#8fc5ad 100%)", border: "#d3ac45", shard: "#a4cd9e" },
      { grad: "linear-gradient(145deg,#a5d6e6 0%,#c7e1d7 58%,#dfe8d0 100%)", border: "#dcb84e", shard: "#b7dddd" },
      { grad: "linear-gradient(145deg,#d7bdd3 0%,#e7c7d4 52%,#c2d5e8 100%)", border: "#79b9a3", shard: "#d8bfd3" }
    ];
    const STAR_COLORS = ["#EC8E76", "#F0A1B7", "#F7DF8A", "#82B7DE", "#8EC6AE"];
    const CENTER = new Set([13, 14, 15, 16, 23, 24, 25, 26, 33, 34, 35, 36, 43, 44, 45, 46]);
    const PIXEL_CAKE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#F7DF8A" d="M3 7h10v1h1v5h-1v1H3v-1H2V8h1V7z"/><path fill="#EC8E76" d="M4 4h1v4H4zM7 3h1v5H7zM10 4h1v4h-1z"/><path fill="#5e5651" d="M4 3h1v1H4zM7 2h1v1H7zM10 3h1v1h-1zM4 9h8v1H4zM4 11h8v1H4z"/></svg>';
    const PIXEL_STAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#F7DF8A" stroke="#5e5651" stroke-width="1" d="M7 2h2v2h2v1h2v2h-2v1h-2v2h2v2h-2v-1H7v1H5v-2h2V8H5V7H3V5h2V4h2V2z"/></svg>';

    const phrases = Array.isArray(getValue("greetingCard.stickyNotePhrases"))
      ? getValue("greetingCard.stickyNotePhrases")
      : ["开心", "被爱", "自由", "发光", "好运"];
    const count = clamp(Number(getValue("greetingCard.stickyNoteCount")) || 60, 20, 80);
    const random = rng(6060);
    const records = [];
    const pointer = { x: -9999, y: -9999, has: false };
    const state = { active: false, revealed: false, openTimeline: null, physicsId: 0, lastTime: 0, burstParticles: [], burstTweens: [] };
    const softSpring = window.CustomEase ? CustomEase.create("postitSoftSpring", "0.22,1,0.36,1") : "power3.out";
    const cardPop = window.CustomEase ? CustomEase.create("postitCardPop", "0.34,1.56,0.64,1") : "back.out(1.7)";

    const artworkSource = getValue("greetingCard.centerArtwork");
    artwork.alt = hydrateTemplate(getValue("greetingCard.centerArtworkAlt") || "生日祝福艺术字");
    if (artworkSource) artwork.src = artworkSource;
    gsap.set(nameUnderlay, { x: 0, y: 0, xPercent: 0, yPercent: 0, opacity: 0, scale: 0.92 });

    function buildColors() {
      const counts = [10, 10, 10, 10, 10, 10];
      const colors = new Array(60).fill(-1);
      function canUse(index, color) {
        const row = Math.floor(index / 10);
        const col = index % 10;
        const neighbors = [];
        if (col > 0) neighbors.push(index - 1);
        if (col < 9) neighbors.push(index + 1);
        if (row > 0) neighbors.push(index - 10);
        if (row < 5) neighbors.push(index + 10);
        if (row > 0 && col > 0) neighbors.push(index - 11);
        if (row > 0 && col < 9) neighbors.push(index - 9);
        if (row < 5 && col > 0) neighbors.push(index + 9);
        if (row < 5 && col < 9) neighbors.push(index + 11);
        return neighbors.every(function (neighbor) {
          return colors[neighbor] !== color;
        });
      }
      function solve(index) {
        if (index === 60) return true;
        const order = [0, 1, 2, 3, 4, 5].sort(function (a, b) {
          return ((a * 5 + index * 7) % 6) - ((b * 5 + index * 7) % 6);
        });
        for (let i = 0; i < order.length; i += 1) {
          const color = order[i];
          if (counts[color] > 0 && canUse(index, color)) {
            counts[color] -= 1;
            colors[index] = color;
            if (solve(index + 1)) return true;
            counts[color] += 1;
            colors[index] = -1;
          }
        }
        return false;
      }
      solve(0);
      return colors;
    }

    const colorMap = buildColors();
    grid.textContent = "";

    for (let index = 0; index < count; index += 1) {
      const col = index % 10;
      const row = Math.floor(index / 10);
      const distance = Math.hypot(col - 4.5, row - 2.5);
      const delay = distance * 0.028;
      const hasEgg = index % 3 === 1;
      const eggKind = Math.floor(index / 3) % 3;
      const palette = PALETTES[(colorMap[index] >= 0 ? colorMap[index] : index % 6) % PALETTES.length];

      const slot = document.createElement("div");
      slot.className = "postit-slot";
      const shadow = document.createElement("div");
      shadow.className = "postit-shadow";
      shadow.setAttribute("aria-hidden", "true");

      const egg = document.createElement("div");
      egg.className = "postit-egg";
      egg.setAttribute("aria-hidden", "true");
      if (hasEgg) {
        if (eggKind === 0) {
          const doodle = document.createElement("span");
          doodle.className = "egg-doodle";
          doodle.innerHTML = PIXEL_CAKE;
          egg.append(doodle);
        } else if (eggKind === 1) {
          const phrase = document.createElement("span");
          phrase.className = "egg-text";
          phrase.textContent = String(phrases[Math.floor(index / 3) % phrases.length] || "生日快乐");
          egg.append(phrase);
        } else {
          const doodle = document.createElement("span");
          doodle.className = "egg-doodle";
          doodle.innerHTML = PIXEL_STAR;
          egg.append(doodle);
        }
      }

      const note = document.createElement("button");
      note.type = "button";
      note.className = "postit";
      note.setAttribute(
        "aria-label",
        CENTER.has(index)
          ? "掀开覆盖生日艺术字的便利贴"
          : hasEgg
            ? "掀开便利贴，查看藏在下面的祝福"
            : "掀开便利贴"
      );
      note.setAttribute("aria-pressed", "false");
      note.style.setProperty("--grad", palette.grad);
      note.style.setProperty("--border", palette.border);
      const curl = document.createElement("span");
      curl.className = "postit-curl";
      curl.setAttribute("aria-hidden", "true");
      note.append(curl);

      slot.append(shadow, egg, note);
      grid.append(slot);

      const record = {
        index: index,
        slot: slot,
        note: note,
        shadow: shadow,
        egg: egg,
        curl: curl,
        hasEgg: hasEgg,
        delay: delay,
        shardColor: palette.shard,
        baseX: (random() - 0.5) * 8,
        baseY: (random() - 0.5) * 8,
        baseRotation: (random() - 0.5) * 5.6,
        lift: 0,
        target: 0,
        hovered: false,
        focus: false,
        pinned: false,
        tilt: 0,
        centerX: 0,
        centerY: 0,
        zSet: false,
        removed: false
      };
      records.push(record);
      gsap.set(slot, { x: record.baseX, y: record.baseY, rotation: record.baseRotation });
      applyRecord(record, 0);

      note.addEventListener("pointerenter", function (event) {
        if (record.removed) return;
        record.hovered = true;
        updatePointerFromEvent(event);
        ensurePhysicsLoop();
      });
      note.addEventListener("pointerleave", function () {
        record.hovered = false;
        ensurePhysicsLoop();
      });
      note.addEventListener("focus", function () {
        record.focus = true;
        ensurePhysicsLoop();
      });
      note.addEventListener("blur", function () {
        record.focus = false;
        ensurePhysicsLoop();
      });
      note.addEventListener("click", function () {
        if (record.removed) return;
        if (CENTER.has(index)) {
          revealArtwork();
          return;
        }
        record.pinned = !record.pinned;
        note.setAttribute("aria-pressed", record.pinned ? "true" : "false");
        ensurePhysicsLoop();
      });
    }

    function applyRecord(record, lift) {
      const l = clamp(lift, 0, 1);
      const tilt = record.tilt * 10 * l;
      record.note.style.transform =
        "translate3d(0," + (-4 * l).toFixed(2) + "px," + (18 * l).toFixed(2) + "px) " +
        "rotateX(" + (55 * l).toFixed(2) + "deg) rotateY(" + tilt.toFixed(2) + "deg) " +
        "scale(" + (1 + 0.022 * l).toFixed(4) + ")";
      record.shadow.style.transform =
        "translate3d(" + (6 + 2 * l).toFixed(2) + "px," + (8 + 16 * l).toFixed(2) + "px,-8px) scale(" + (1 + 0.06 * l).toFixed(4) + ")";
      record.shadow.style.opacity = (1 - 0.38 * l).toFixed(3);
      record.curl.style.transform = "scale(" + (1 + 0.55 * l).toFixed(3) + ") rotate(" + (8 * l).toFixed(2) + "deg)";
      record.egg.style.opacity = clamp((l - 0.08) / 0.58, 0, 1).toFixed(3);
      record.egg.style.transform =
        "translateY(" + (8 - 8 * l).toFixed(2) + "px) scale(" + (0.94 + 0.06 * l).toFixed(4) + ")";
      const shouldRaise = l > 0.035;
      if (shouldRaise !== record.zSet) {
        record.zSet = shouldRaise;
        record.slot.style.zIndex = shouldRaise ? "10" : "";
      }
    }

    function updatePointerFromEvent(event) {
      const rect = scene.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.has = true;
    }

    scene.addEventListener("pointermove", function (event) {
      if (!state.active) return;
      updatePointerFromEvent(event);
      ensurePhysicsLoop();
    });
    scene.addEventListener("pointerleave", function () {
      pointer.has = false;
      ensurePhysicsLoop();
    });

    function measureCenters() {
      if (!state.active) return;
      const sceneRect = scene.getBoundingClientRect();
      records.forEach(function (record) {
        const rect = record.slot.getBoundingClientRect();
        record.centerX = rect.left - sceneRect.left + rect.width / 2;
        record.centerY = rect.top - sceneRect.top + rect.height / 2;
      });
    }

    function ensurePhysicsLoop() {
      if (!state.active || state.physicsId) return;
      state.lastTime = performance.now();
      state.physicsId = window.requestAnimationFrame(physicsTick);
    }

    function physicsTick(now) {
      if (!state.active) {
        state.physicsId = 0;
        return;
      }
      const delta = Math.min(34, Math.max(8, now - state.lastTime));
      state.lastTime = now;
      const damping = prefersReducedMotion ? 1 : 1 - Math.pow(1 - 0.14, delta / 16.667);
      const radius = clamp(scene.clientWidth * 0.115, 155, 235);
      let moving = false;

      records.forEach(function (record) {
        if (record.removed) return;
        let direct = record.hovered || record.focus || record.pinned ? 1 : 0;
        let near = 0;
        if (pointer.has) {
          const dx = pointer.x - record.centerX;
          const dy = pointer.y - record.centerY;
          const distance = Math.hypot(dx, dy);
          if (distance < radius) near = Math.pow(1 - distance / radius, 1.55) * 0.58;
          if (record.hovered || distance < Math.max(78, scene.clientWidth * 0.056)) {
            record.tilt = clamp(dx / 78, -1, 1);
          }
        }
        if (prefersReducedMotion) near = 0;
        record.target = Math.max(direct, near);
        const difference = record.target - record.lift;
        if (Math.abs(difference) > 0.001) {
          record.lift += difference * damping;
          if (Math.abs(record.target - record.lift) < 0.001) record.lift = record.target;
          moving = true;
        } else {
          record.lift = record.target;
        }
        applyRecord(record, record.lift);
      });

      if (moving) state.physicsId = window.requestAnimationFrame(physicsTick);
      else state.physicsId = 0;
    }

    function resetNotes() {
      records.forEach(function (record) {
        gsap.killTweensOf(record.slot);
        record.removed = false;
        record.lift = 0;
        record.target = 0;
        record.hovered = false;
        record.focus = false;
        record.pinned = false;
        record.tilt = 0;
        record.note.setAttribute("aria-pressed", "false");
        record.slot.style.visibility = "visible";
        applyRecord(record, 0);
        gsap.set(record.slot, {
          x: record.baseX,
          y: record.baseY,
          rotation: record.baseRotation,
          scale: 1,
          opacity: 1
        });
      });
    }

    function clearBurst() {
      state.burstTweens.forEach(function (tween) { tween.kill(); });
      state.burstTweens = [];
      if (state.burstParticles.length) {
        gsap.killTweensOf(state.burstParticles);
        gsap.set(state.burstParticles, { opacity: 0, x: 0, y: 0, scale: 0 });
      }
    }

    function createBurstParticles() {
      burstLayer.textContent = "";
      state.burstParticles = [];
      const burstRandom = rng(202607);
      for (let i = 0; i < 44; i += 1) {
        const angle = (i / 44) * Math.PI * 2 + (burstRandom() - 0.5) * 0.35;
        const radius = 230 + burstRandom() * 360;
        const element = document.createElement("i");
        if (i % 4 === 0) {
          element.className = "notes-burst-particle notes-burst-pixel";
          element.style.background = STAR_COLORS[i % 5];
        } else {
          const size = 12 + burstRandom() * 24;
          element.className = "notes-burst-particle notes-burst-star";
          element.style.width = size.toFixed(1) + "px";
          element.style.height = size.toFixed(1) + "px";
          element.style.background = STAR_COLORS[i % 5];
        }
        element._target = {
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius * 0.68,
          rotation: (burstRandom() - 0.5) * 120,
          scale: i % 4 === 0 ? 1 : 0.82 + burstRandom() * 0.36
        };
        gsap.set(element, { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 0, opacity: 0 });
        burstLayer.append(element);
        state.burstParticles.push(element);
      }
      for (let i = 0; i < 14; i += 1) {
        const angle = (i / 14) * Math.PI * 2 + burstRandom() * 0.2;
        const radius = 195 + burstRandom() * 190;
        const element = document.createElement("i");
        element.className = "notes-burst-particle notes-burst-shard";
        element.style.background = PALETTES[i % PALETTES.length].shard;
        element._target = {
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius * 0.66,
          rotation: (burstRandom() - 0.5) * 100,
          scale: 0.55 + burstRandom() * 0.7
        };
        gsap.set(element, { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 0, opacity: 0 });
        burstLayer.append(element);
        state.burstParticles.push(element);
      }
    }

    function revealArtwork() {
      if (state.revealed) return;
      state.revealed = true;
      const centerRecords = records.filter(function (record) {
        return CENTER.has(record.index) && !record.removed;
      });
      centerRecords.forEach(function (record) {
        record.removed = true;
        record.hovered = false;
        record.focus = false;
        record.pinned = false;
        record.lift = 0;
        record.target = 0;
        gsap.killTweensOf([record.slot, record.note, record.shadow, record.egg]);
      });

      if (!state.burstParticles.length) createBurstParticles();
      clearBurst();
      gsap.set(state.burstParticles, { opacity: 0, x: 0, y: 0, scale: 0, rotation: 0 });
      gsap.set(nameUnderlay, { x: 0, y: 0, xPercent: 0, yPercent: 0, opacity: 0, scale: 0.92 });

      if (prefersReducedMotion) {
        centerRecords.forEach(function (record) {
          record.slot.style.visibility = "hidden";
          gsap.set(record.slot, { opacity: 0 });
        });
        gsap.set(nameUnderlay, { opacity: 1, scale: 1 });
        gsap.set(state.burstParticles, {
          x: function (i, el) { return el._target.x; },
          y: function (i, el) { return el._target.y; },
          rotation: function (i, el) { return el._target.rotation; },
          scale: function (i, el) { return el._target.scale; },
          opacity: 0.78
        });
        return;
      }

      gsap.to(nameUnderlay, { opacity: 1, scale: 1, duration: 0.55, ease: "back.out(1.4)", delay: 0.08 });
      centerRecords.forEach(function (record, i) {
        const col = record.index % 10;
        const row = Math.floor(record.index / 10);
        gsap.to(record.slot, {
          x: record.baseX + (col - 4.5) * 24,
          y: record.baseY + (row - 2.5) * 20,
          rotation: record.baseRotation + (col < 4.5 ? -38 : 38),
          scale: 0.18,
          opacity: 0,
          duration: 0.42,
          delay: i * 0.012,
          ease: "power2.in",
          onComplete: function () {
            record.slot.style.visibility = "hidden";
          }
        });
      });

      state.burstTweens.push(
        gsap.to(state.burstParticles, {
          x: function (i, el) { return el._target.x; },
          y: function (i, el) { return el._target.y; },
          rotation: function (i, el) { return el._target.rotation; },
          scale: function (i, el) { return el._target.scale; },
          opacity: 1,
          duration: 0.72,
          ease: "back.out(1.7)",
          stagger: { each: 0.006, from: "random" }
        }),
        gsap.to(state.burstParticles, {
          opacity: 0,
          duration: 0.36,
          delay: 1.02,
          ease: "power1.out"
        })
      );
    }

    function openWall() {
      if (state.openTimeline) state.openTimeline.kill();
      clearBurst();
      state.active = true;
      state.revealed = false;
      pointer.has = false;
      resetNotes();
      gsap.set(nameUnderlay, { x: 0, y: 0, xPercent: 0, yPercent: 0, opacity: 0, scale: 0.92 });
      window.requestAnimationFrame(function () {
        measureCenters();
        window.setTimeout(measureCenters, 320);
      });

      if (prefersReducedMotion || IS_PREVIEW) {
        records.forEach(function (record) {
          gsap.set(record.slot, {
            x: record.baseX,
            y: record.baseY,
            rotation: record.baseRotation,
            scale: 1,
            opacity: 1
          });
        });
        return;
      }

      records.forEach(function (record) {
        gsap.set(record.slot, {
          x: record.baseX,
          y: record.baseY,
          rotation: record.baseRotation,
          scale: 0.6,
          opacity: 0
        });
        gsap.to(record.slot, {
          scale: 1,
          opacity: 1,
          duration: 0.5,
          delay: record.delay,
          ease: softSpring,
          overwrite: "auto"
        });
      });
    }

    return {
      open: openWall,
      reset: function () {
        state.active = false;
        state.revealed = false;
        pointer.has = false;
        if (state.openTimeline) {
          state.openTimeline.kill();
          state.openTimeline = null;
        }
        if (state.physicsId) {
          window.cancelAnimationFrame(state.physicsId);
          state.physicsId = 0;
        }
        clearBurst();
        resetNotes();
        gsap.killTweensOf(nameUnderlay);
        gsap.set(nameUnderlay, { x: 0, y: 0, xPercent: 0, yPercent: 0, opacity: 0, scale: 0.92 });
      }
    };
  }

  /* Approved homepage + transition to page 02 */
  function setupEnvelope() {
    const scene = document.getElementById("scene-1");
    const envelope = document.getElementById("home-envelope");
    const flap = document.getElementById("home-flap");
    const flapBack = document.getElementById("home-flap-back");
    const cardGroup = document.getElementById("home-card-group");
    const mainCard = document.getElementById("home-card-main");
    const coralCard = document.getElementById("home-card-coral");
    const pinkCard = document.getElementById("home-card-pink");
    const greenStar = document.getElementById("home-star-green");
    const burstLayer = document.getElementById("home-burst-layer");
    const paperWash = document.getElementById("home-paper-wash");
    if (
      !scene ||
      !envelope ||
      !flap ||
      !flapBack ||
      !cardGroup ||
      !mainCard ||
      !coralCard ||
      !pinkCard ||
      !greenStar ||
      !burstLayer ||
      !paperWash
    ) {
      return { enter: function () {}, reset: function () {} };
    }

    const flapEase = window.CustomEase ? CustomEase.create("homeFlapEase", "0.22,1,0.36,1") : "power4.out";
    const cardPopEase = window.CustomEase ? CustomEase.create("homeCardPopEase", "0.34,1.56,0.64,1") : "back.out(1.7)";
    const sideEase = window.CustomEase ? CustomEase.create("homeSideEase", "0.42,0,0.58,1") : "power2.inOut";
    const zoomEase = window.CustomEase ? CustomEase.create("homeZoomEase", "0.76,0,0.24,1") : "power4.inOut";
    const state = { timeline: null, transition: null, complete: false, transitioning: false, particles: [] };
    const cards = [mainCard, coralCard, pinkCard];
    const random = rng(202606);

    function createBurstParticles() {
      const colors = ["#EC8E76", "#F0A1B7", "#8EC6AE", "#F7DF8A", "#B9DCEB", "#82B7DE"];
      for (let index = 0; index < 54; index += 1) {
        const kindPool = ["star", "dot", "strip", "wave", "star", "dot"];
        const kind = kindPool[index % kindPool.length];
        const color = colors[index % colors.length];
        let element;
        if (kind === "wave") {
          element = document.createElement("span");
          element.className = "home-burst-particle burst-wave";
          element.style.color = color;
          element.style.width = (52 + random() * 42).toFixed(0) + "px";
          element.style.height = "22px";
          element.innerHTML = '<svg viewBox="0 0 70 24" width="100%" height="100%" aria-hidden="true"><path d="M4 14 C15 1 24 24 36 11 S57 2 66 14"></path></svg>';
        } else if (kind === "star") {
          element = document.createElement("span");
          element.className = "home-burst-particle burst-star";
          const size = 15 + random() * 20;
          element.style.width = size.toFixed(0) + "px";
          element.style.height = size.toFixed(0) + "px";
          element.style.background = color;
        } else if (kind === "strip") {
          element = document.createElement("span");
          element.className = "home-burst-particle burst-strip";
          element.style.width = (16 + random() * 16).toFixed(0) + "px";
          element.style.height = (6 + random() * 5).toFixed(0) + "px";
          element.style.background = color;
        } else {
          element = document.createElement("span");
          element.className = "home-burst-particle burst-dot";
          const size = 7 + random() * 10;
          element.style.width = size.toFixed(0) + "px";
          element.style.height = size.toFixed(0) + "px";
          element.style.background = color;
        }
        element._burst = {
          angle: (index / 54) * Math.PI * 2 + (random() - 0.5) * 0.55,
          radius: 240 + random() * (index % 3 === 0 ? 520 : 360),
          rotation: (random() - 0.5) * 360,
          scale: 0.7 + random() * 0.9
        };
        gsap.set(element, { xPercent: -50, yPercent: -50 });
        burstLayer.append(element);
        state.particles.push(element);
      }
    }

    function resetBurst() {
      if (state.particles.length) {
        gsap.killTweensOf(state.particles);
        gsap.set(state.particles, { x: 0, y: 0, scale: 0, rotation: 0, opacity: 0 });
      }
      gsap.killTweensOf(paperWash);
      gsap.set(paperWash, { opacity: 0 });
    }

    function setInitialState() {
      state.complete = false;
      state.transitioning = false;
      envelope.classList.remove("is-complete", "is-transitioning");
      resetBurst();
      gsap.set(cardGroup, {
        x: 0,
        y: 0,
        z: 0,
        scale: 1,
        rotation: 0,
        rotationX: 0,
        rotationY: 0,
        opacity: 1,
        zIndex: 2,
        transformOrigin: "47% 45%"
      });
      gsap.set(flap, { z: 65, rotationX: 0, rotationY: 0, opacity: 1, transformOrigin: "50% 0%" });
      gsap.set(flapBack, { opacity: 0, scale: 0.86, z: -40, transformOrigin: "50% 100%" });
      gsap.set(mainCard, { x: 0, y: 110, z: -10, rotation: -8, scale: 0.75, opacity: 0 });
      gsap.set(coralCard, { x: -80, y: 95, z: -8, rotation: -4, scale: 0.8, opacity: 0 });
      gsap.set(pinkCard, { x: -90, y: 90, z: -4, rotation: -10, scale: 0.7, opacity: 0 });
      gsap.set(greenStar, { x: 0, y: 0, z: 48, scale: 0, rotation: -28, opacity: 0 });
    }

    function setFinalState() {
      resetBurst();
      gsap.set(cardGroup, {
        x: 0,
        y: 0,
        z: 0,
        scale: 1,
        rotation: 0,
        rotationX: 0,
        rotationY: 0,
        opacity: 1,
        zIndex: 2,
        transformOrigin: "47% 45%"
      });
      gsap.set(flap, { z: 0, rotationX: -160, rotationY: 0, opacity: 0, transformOrigin: "50% 0%" });
      gsap.set(flapBack, { opacity: 1, scale: 1, z: -40, transformOrigin: "50% 100%" });
      gsap.set(mainCard, { x: 0, y: 0, z: 7, rotation: -2.6, scale: 1, opacity: 1 });
      gsap.set(coralCard, { x: 0, y: 0, z: 20, rotation: 6.1, scale: 1, opacity: 1 });
      gsap.set(pinkCard, { x: 0, y: 0, z: 34, rotation: -8.5, scale: 1, opacity: 1 });
      gsap.set(greenStar, { x: 0, y: 0, z: 48, scale: 1, rotation: -11, opacity: 1 });
      state.complete = true;
      state.transitioning = false;
      envelope.classList.add("is-complete");
      envelope.classList.remove("is-transitioning");
    }

    function play(delay) {
      if (state.timeline) state.timeline.kill();
      if (state.transition) state.transition.kill();
      state.timeline = null;
      state.transition = null;
      if (prefersReducedMotion || IS_PREVIEW) {
        setFinalState();
        return;
      }
      setInitialState();
      state.timeline = gsap.timeline({
        delay: delay === undefined ? 0.3 : delay,
        defaults: { overwrite: "auto" },
        onStart: function () {
          state.complete = false;
        },
        onComplete: function () {
          state.complete = true;
          envelope.classList.add("is-complete");
          state.timeline = null;
        }
      });
      state.timeline
        .to(flap, { rotationX: -160, z: 0, duration: 1.05, ease: flapEase }, 0)
        .to(flap, { opacity: 0, duration: 0.22, ease: "power1.out" }, 0.82)
        .to(flapBack, { opacity: 1, scale: 1, duration: 0.46, ease: "power2.out" }, 0.56)
        .to(mainCard, { y: 0, z: 7, rotation: -2.6, scale: 1, opacity: 1, duration: 1.16, ease: cardPopEase }, 0.42)
        .to(coralCard, { x: 0, y: 0, z: 20, rotation: 6.1, scale: 1, opacity: 1, duration: 0.92, ease: sideEase }, 0.83)
        .to(pinkCard, { x: 0, y: 0, z: 34, rotation: -8.5, scale: 1, opacity: 1, duration: 0.88, ease: cardPopEase }, 1.02)
        .to(greenStar, { scale: 1, opacity: 1, rotation: -11, duration: 0.62, ease: "back.out(2)" }, 1.18);
    }

    function startZoom() {
      const particles = state.particles;
      gsap.set(particles, { x: 0, y: 0, scale: 0, rotation: 0, opacity: 0 });
      gsap.to(particles, {
        x: function (index, element) {
          return Math.cos(element._burst.angle) * element._burst.radius;
        },
        y: function (index, element) {
          return Math.sin(element._burst.angle) * element._burst.radius;
        },
        rotation: function (index, element) {
          return element._burst.rotation;
        },
        scale: function (index, element) {
          return element._burst.scale;
        },
        opacity: 1,
        duration: 0.86,
        ease: "power3.out",
        stagger: { each: 0.006, from: "random" },
        overwrite: "auto"
      });
      gsap.to(particles, {
        opacity: 0,
        duration: 0.3,
        delay: 0.74,
        ease: "power1.out",
        overwrite: false
      });

      state.transition = gsap.timeline({
        onComplete: function () {
          if (typeof window.__birthdayGoToScene === "function") {
            window.__birthdayGoToScene(2, "auto");
          }
        }
      });
      state.transition
        .to(cardGroup, { scale: 6.8, duration: 0.75, ease: zoomEase }, 0)
        .to(paperWash, { opacity: 1, duration: 0.25, ease: "power2.inOut" }, 0.5)
        .to({}, { duration: 0.31 }, 0.75);
    }

    function startTransition() {
      if (!state.complete || state.transitioning) return;
      state.transitioning = true;
      envelope.classList.remove("is-complete");
      envelope.classList.add("is-transitioning");
      gsap.killTweensOf(cards);
      if (state.timeline) state.timeline.kill();
      state.timeline = null;
      if (state.transition) state.transition.kill();
      state.transition = null;

      const extractTimeline = gsap.timeline({ defaults: { overwrite: "auto" } });
      extractTimeline
        .set(cardGroup, { zIndex: 50 })
        .to(cardGroup, { y: -112, z: 170, rotationX: -6, scale: 1.035, duration: 0.55, ease: cardPopEase }, 0)
        .to(mainCard, { y: -18, rotation: -4, duration: 0.55, ease: cardPopEase }, 0)
        .to(coralCard, { x: 26, y: -8, rotation: 9, duration: 0.5, ease: sideEase }, 0)
        .to(pinkCard, { x: -22, y: -12, rotation: -12, duration: 0.5, ease: cardPopEase }, 0)
        .to(greenStar, { x: -8, y: -6, scale: 1.12, rotation: -15, duration: 0.45, ease: cardPopEase }, 0)
        .call(startZoom, null, 0.7);
      state.timeline = extractTimeline;
    }

    function hoverCards(isHover) {
      if (!state.complete || state.transitioning) return;
      gsap.to(cards, { y: isHover ? -8 : 0, duration: 0.35, ease: cardPopEase, overwrite: "auto" });
    }

    envelope.addEventListener("mouseenter", function () {
      hoverCards(true);
    });
    envelope.addEventListener("mouseleave", function () {
      hoverCards(false);
    });
    envelope.addEventListener("click", startTransition);
    envelope.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        startTransition();
      }
    });

    createBurstParticles();
    setInitialState();
    return {
      enter: function (delay) {
        play(delay === undefined ? 0.3 : delay);
      },
      reset: function () {
        if (state.timeline) state.timeline.kill();
        if (state.transition) state.transition.kill();
        state.timeline = null;
        state.transition = null;
        setInitialState();
      }
    };
  }

  /* Approved homepage: 3D envelope opening timeline */
  function setupLegacyHomepageEnvelope() {
    const envelope = document.getElementById("home-envelope");
    const flap = document.getElementById("home-flap");
    const flapBack = document.getElementById("home-flap-back");
    const mainCard = document.getElementById("home-card-main");
    const coralCard = document.getElementById("home-card-coral");
    const pinkCard = document.getElementById("home-card-pink");
    const greenStar = document.getElementById("home-star-green");
    if (!envelope || !flap || !flapBack || !mainCard || !coralCard || !pinkCard || !greenStar) {
      return { enter: function () {}, reset: function () {} };
    }

    const flapEase = window.CustomEase ? CustomEase.create("homeFlapEase", "0.22,1,0.36,1") : "power4.out";
    const cardPopEase = window.CustomEase ? CustomEase.create("homeCardPopEase", "0.34,1.56,0.64,1") : "back.out(1.7)";
    const sideEase = window.CustomEase ? CustomEase.create("homeSideEase", "0.42,0,0.58,1") : "power2.inOut";
    const state = { timeline: null };

    function setInitialState() {
      gsap.set(flap, { z: 65, rotationX: 0, rotationY: 0, transformOrigin: "50% 0%" });
      gsap.set(flap, { opacity: 1 });
      gsap.set(flapBack, { opacity: 0, scale: 0.86, z: -40, transformOrigin: "50% 100%" });
      gsap.set(mainCard, { x: 0, y: 110, z: -10, rotation: -8, scale: 0.75, opacity: 0 });
      gsap.set(coralCard, { x: -80, y: 95, z: -8, rotation: -4, scale: 0.8, opacity: 0 });
      gsap.set(pinkCard, { x: -90, y: 90, z: -4, rotation: -10, scale: 0.7, opacity: 0 });
      gsap.set(greenStar, { x: 0, y: 0, z: 48, scale: 0, rotation: -28, opacity: 0 });
      envelope.classList.remove("is-complete");
    }

    function setFinalState() {
      gsap.set(flap, { z: 0, rotationX: -160, rotationY: 0, opacity: 0, transformOrigin: "50% 0%" });
      gsap.set(flapBack, { opacity: 1, scale: 1, z: -40, transformOrigin: "50% 100%" });
      gsap.set(mainCard, { x: 0, y: 0, z: 7, rotation: -2.6, scale: 1, opacity: 1 });
      gsap.set(coralCard, { x: 0, y: 0, z: 20, rotation: 6.1, scale: 1, opacity: 1 });
      gsap.set(pinkCard, { x: 0, y: 0, z: 34, rotation: -8.5, scale: 1, opacity: 1 });
      gsap.set(greenStar, { x: 0, y: 0, z: 48, scale: 1, rotation: -11, opacity: 1 });
      envelope.classList.add("is-complete");
    }

    function play(delay) {
      if (state.timeline) state.timeline.kill();
      state.timeline = null;
      if (prefersReducedMotion || IS_PREVIEW) {
        setFinalState();
        return;
      }

      setInitialState();
      state.timeline = gsap.timeline({
        delay: delay === undefined ? 0.3 : delay,
        defaults: { overwrite: "auto" },
        onComplete: function () {
          envelope.classList.add("is-complete");
          state.timeline = null;
        }
      });
      state.timeline
        .to(flap, { rotationX: -160, z: 0, duration: 1.05, ease: flapEase }, 0)
        .to(flap, { opacity: 0, duration: 0.22, ease: "power1.out" }, 0.82)
        .to(flapBack, { opacity: 1, scale: 1, duration: 0.46, ease: "power2.out" }, 0.56)
        .to(
          mainCard,
          { y: 0, z: 7, rotation: -2.6, scale: 1, opacity: 1, duration: 1.16, ease: cardPopEase },
          0.42
        )
        .to(
          coralCard,
          { x: 0, y: 0, z: 20, rotation: 6.1, scale: 1, opacity: 1, duration: 0.92, ease: sideEase },
          0.83
        )
        .to(
          pinkCard,
          { x: 0, y: 0, z: 34, rotation: -8.5, scale: 1, opacity: 1, duration: 0.88, ease: cardPopEase },
          1.02
        )
        .to(
          greenStar,
          { scale: 1, opacity: 1, rotation: -11, duration: 0.62, ease: "back.out(2)" },
          1.18
        );
    }

    envelope.addEventListener("click", function () {
      play(0.04);
    });
    envelope.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        play(0.04);
      }
    });

    setInitialState();
    return {
      enter: function (delay) {
        play(delay === undefined ? 0.3 : delay);
      },
      reset: function () {
        if (state.timeline) state.timeline.kill();
        state.timeline = null;
        setInitialState();
      }
    };
  }

  /* Scene navigation — GSAP ScrollTrigger + ScrollToPlugin */
  function setupSceneManager() {
    stageElement = document.getElementById("stage");
    sceneElements = Array.prototype.slice.call(document.querySelectorAll(".scene"));
    sceneTabs = Array.prototype.slice.call(document.querySelectorAll(".scene-tab"));
    const previousButton = document.getElementById("prev-scene");
    const nextButton = document.getElementById("next-scene");
    if (!stageElement || !sceneElements.length) return;
    appState.sceneCount = sceneElements.length;
    let programmaticScroll = false;

    function setActive(sceneNumber) {
      const nextScene = clamp(Number(sceneNumber) || 1, 1, sceneElements.length);
      const previousScene = appState.currentScene;
      appState.currentScene = nextScene;
      document.body.dataset.scene = String(nextScene);

      sceneTabs.forEach(function (tab) {
        if (Number(tab.getAttribute("data-go")) === nextScene) tab.setAttribute("aria-current", "page");
        else tab.removeAttribute("aria-current");
      });
      if (previousButton) previousButton.disabled = nextScene === 1;
      if (nextButton) nextButton.disabled = nextScene === sceneElements.length;

      if (nextScene === 1 && previousScene !== 1 && envelopeController) {
        envelopeController.enter(0.3);
      }

      if (nextScene === 2 && notesController) {
        if (previousScene !== 2) notesController.reset();
        window.setTimeout(function () {
          notesController.open();
        }, 45);
      }

      if (previousScene === 2 && nextScene !== 2 && notesController) {
        notesController.reset();
      }

      if (wishController) {
        wishController.setActive(nextScene === 3);
        if (nextScene === 3 && previousScene !== 3) wishController.enter();
      }

      if (ageController) ageController.setActive(nextScene === 4);

      appState.calendarSceneActive = nextScene === 5;
      if (appState.calendarSceneActive) {
        appState.calendarLastSecond = new Date().getSeconds();
        if (calendarController) calendarController.enter();
      }
    }

    function goToScene(sceneNumber, behavior) {
      const targetNumber = clamp(sceneNumber, 1, sceneElements.length);
      const target = sceneElements[targetNumber - 1];
      if (!target) return;
      const instant = behavior === "auto" || prefersReducedMotion;
      if (sceneScrollTween) sceneScrollTween.kill();
      if (instant) {
        stageElement.scrollTop = target.offsetTop;
        setActive(targetNumber);
      } else {
        programmaticScroll = true;
        sceneScrollTween = gsap.to(stageElement, {
          duration: 1.05,
          ease: "power3.inOut",
          scrollTo: { y: target.offsetTop, autoKill: false },
          onComplete: function () {
            sceneScrollTween = null;
            programmaticScroll = false;
            setActive(targetNumber);
          }
        });
      }
    }

    window.__birthdayGoToScene = goToScene;

    document.addEventListener("click", function (event) {
      const goButton = event.target.closest("[data-go]");
      if (!goButton || goButton.disabled) return;
      goToScene(Number(goButton.getAttribute("data-go")));
    });

    if (previousButton) previousButton.addEventListener("click", function () { goToScene(appState.currentScene - 1); });
    if (nextButton) nextButton.addEventListener("click", function () { goToScene(appState.currentScene + 1); });

    document.addEventListener("keydown", function (event) {
      if (event.defaultPrevented) return;
      if (event.target && event.target.closest && event.target.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "ArrowLeft") goToScene(appState.currentScene - 1);
      if (event.key === "ArrowRight") goToScene(appState.currentScene + 1);
    });

    const params = new URLSearchParams(window.location.search);
    const hashMatch = window.location.hash.match(/scene-(\d+)/);
    const requested = clamp(Number(params.get("scene") || (hashMatch ? hashMatch[1] : 1)) || 1, 1, sceneElements.length);
    const target = sceneElements[requested - 1];
    stageElement.scrollTop = target ? target.offsetTop : 0;
    setActive(requested);
    if (requested === 1 && envelopeController) {
      envelopeController.enter(0.3);
    }

    let scrollTicking = false;
    stageElement.addEventListener("scroll", function () {
      if (programmaticScroll || scrollTicking) return;
      scrollTicking = true;
      window.requestAnimationFrame(function () {
        scrollTicking = false;
        const probe = stageElement.scrollTop + stageElement.clientHeight * 0.46;
        let bestScene = 1;
        let bestDistance = Infinity;
        sceneElements.forEach(function (scene, index) {
          const top = scene.offsetTop;
          const bottom = top + scene.offsetHeight;
          let distance = 0;
          if (probe < top) distance = top - probe;
          else if (probe > bottom) distance = probe - bottom;
          if (distance < bestDistance) {
            bestDistance = distance;
            bestScene = index + 1;
          }
        });
        if (bestScene !== appState.currentScene) setActive(bestScene);
      });
    });
  }

  function setupAgeSceneInteractions() {
    const scene = document.getElementById("scene-4");
    if (!scene) return;
    let lastSparkTime = 0;

    scene.addEventListener("pointermove", function (event) {
      if (!ageController || !ageController.isComplete() || !fireworksController) return;
      const now = performance.now();
      if (now - lastSparkTime < 70) return;
      lastSparkTime = now;
      const rect = scene.getBoundingClientRect();
      fireworksController.moveSpark(event.clientX - rect.left, event.clientY - rect.top);
    });

    scene.addEventListener("click", function (event) {
      if (!ageController || !ageController.isComplete() || appState.ageNavigating) return;
      if (event.target.closest("button, a")) return;
      appState.ageNavigating = true;
      const rect = scene.getBoundingClientRect();
      if (fireworksController) fireworksController.burstAt(event.clientX - rect.left, event.clientY - rect.top, 30);
      window.setTimeout(function () {
        if (typeof window.__birthdayGoToScene === "function") window.__birthdayGoToScene(5);
      }, prefersReducedMotion ? 0 : 360);
      window.setTimeout(function () {
        appState.ageNavigating = false;
      }, prefersReducedMotion ? 200 : 1000);
    });
  }

  function init() {
    applyBindings();
    setupImageSlots();
    setupConfetti();
    envelopeController = setupEnvelope();
    notesController = setupStickyNotes();
    wishController = setupWishRack();
    fireworksController = setupFireworksCanvas();
    ageController = setupAgeControl();
    calendarController = setupCalendar();
    setupAgeSceneInteractions();
    setupSceneManager();
    setupMusic();

    window.setInterval(function () {
      if (calendarController) calendarController.update(new Date(), true);
    }, 1000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
