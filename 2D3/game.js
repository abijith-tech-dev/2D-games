(() => {
  "use strict";

  // =========================================================================
  // CONSTANTS & DOM REFERENCES
  // =========================================================================
  const CANVAS_W = 960;
  const CANVAS_H = 540;
  const TILE = 30; // 32 x 18 grid

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const gameShell = document.getElementById("game-shell");

  const hudLevel = document.getElementById("hud-level");
  const hudO2Card = document.getElementById("o2-card");
  const hudO2Val = document.getElementById("hud-o2-val");
  const hudO2Fill = document.getElementById("hud-o2-fill");
  const hudLeaks = document.getElementById("hud-leaks");
  const hudPatchesLabel = document.getElementById("hud-patches-label");
  const hudPatches = document.getElementById("hud-patches");
  const hudTimer = document.getElementById("hud-timer");
  const hudScore = document.getElementById("hud-score");
  const guidedBanner = document.getElementById("guided-banner");

  const btnMute = document.getElementById("btn-mute");
  const btnRestart = document.getElementById("btn-restart");

  const touchJoystick = document.getElementById("touch-joystick");
  const joystickNub = document.getElementById("joystick-nub");
  const btnTouchAction = document.getElementById("btn-touch-action");
  const touchActionTitle = document.getElementById("touch-action-title");
  const touchActionSub = document.getElementById("touch-action-sub");
  const btnTouchBoost = document.getElementById("btn-touch-boost");

  const overlay = document.getElementById("overlay");
  const overlayKicker = document.getElementById("overlay-kicker");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayDesc = document.getElementById("overlay-desc");
  const overlayRules = document.getElementById("overlay-rules");
  const overlayStats = document.getElementById("overlay-stats");
  const btnPrimary = document.getElementById("btn-primary-action");
  const btnSecondary = document.getElementById("btn-secondary-action");

  // =========================================================================
  // PROCEDURAL WEB AUDIO SYNTHESIZER (Zero external assets)
  // =========================================================================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastWeldTick = 0;
      this.lastAlarmTick = 0;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    unlock() {
      const ac = this.ensureContext();
      if (!ac || this._unlocked) return;
      this._unlocked = true;
      try {
        const buf = ac.createBuffer(1, 1, 22050);
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(ac.destination);
        src.start(0);
      } catch (_) {}
    }

    playTone(freq, duration, type = "sine", gainVal = 0.08, slideTo = null) {
      const ac = this.ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    weldTick(nowMs) {
      if (nowMs - this.lastWeldTick < 85) return;
      this.lastWeldTick = nowMs;
      this.playTone(440 + Math.random() * 420, 0.06, "sawtooth", 0.03, 240);
    }

    sealComplete() {
      this.playTone(523.25, 0.11, "triangle", 0.1, 659.25);
      setTimeout(() => this.playTone(783.99, 0.18, "triangle", 0.11, 1046.5), 75);
    }

    switchFlip() {
      this.playTone(280, 0.08, "square", 0.07, 520);
      setTimeout(() => this.playTone(620, 0.12, "sine", 0.08, 760), 55);
    }

    pickup() {
      this.playTone(587.33, 0.09, "sine", 0.08, 880);
      setTimeout(() => this.playTone(880, 0.11, "sine", 0.07, 1174), 60);
    }

    hazardHit() {
      this.playTone(170, 0.22, "sawtooth", 0.12, 65);
    }

    noAmmo() {
      this.playTone(210, 0.12, "square", 0.06, 150);
    }

    lowO2Alarm(nowMs) {
      if (nowMs - this.lastAlarmTick < 1100) return;
      this.lastAlarmTick = nowMs;
      this.playTone(640, 0.13, "sine", 0.05, 480);
    }

    levelWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        setTimeout(() => this.playTone(n, 0.18, "triangle", 0.09), idx * 95);
      });
    }

    gameOver() {
      const notes = [330, 277.18, 220, 146.83];
      notes.forEach((n, idx) => {
        setTimeout(() => this.playTone(n, 0.24, "sawtooth", 0.08), idx * 120);
      });
    }
  }

  const sfx = new SoundFX();

  // =========================================================================
  // LEVEL DEFINITIONS (32 x 18 tile grid, TILE = 30px -> 960 x 540)
  // =========================================================================
  function rectTiles(tx, ty, tw, th, kind = "wall") {
    return { x: tx * TILE, y: ty * TILE, w: tw * TILE, h: th * TILE, kind };
  }

  function ptTiles(tx, ty) {
    return { x: tx * TILE, y: ty * TILE };
  }

  const LEVEL_CONFIGS = [
    // -----------------------------------------------------------------------
    // LEVEL 1: Guided Starter Stage
    // -----------------------------------------------------------------------
    {
      id: 1,
      name: "LVL 1 · GUIDED DECK",
      kicker: "SECTOR G0697 // STAGE 1 BRIEFING",
      title: "STARTER DECK BREACH",
      brief:
        "Four oxygen leaks have ruptured across Deck A. Follow the scanner pings, stand beside each breach, and hold SPACE or E to weld it shut before O₂ runs out.",
      o2Start: 100,
      timeLimit: 90,
      leakDrainRate: 0.42, // % per second per active leak
      sealDuration: 1.25, // seconds to weld a leak
      startingPatches: 6,
      patchCap: null, // No strict cap in L1
      spawn: ptTiles(16, 9),
      roomLabels: [
        { text: "CRYO BAY", ...ptTiles(5.5, 2.1) },
        { text: "SOLAR CONDUIT", ...ptTiles(26, 2.1) },
        { text: "CENTRAL HUB", ...ptTiles(16, 2.1) },
        { text: "CARGO HOLD", ...ptTiles(5.5, 15.8) },
        { text: "AFT THRUSTERS", ...ptTiles(26, 15.8) },
      ],
      walls: [
        // Outer perimeter
        rectTiles(0, 0, 32, 1),
        rectTiles(0, 17, 32, 1),
        rectTiles(0, 1, 1, 16),
        rectTiles(31, 1, 1, 16),
        // Left divider (x = 11) with wide 3-tile gaps at y=4..6 and y=11..13
        rectTiles(11, 1, 1, 3),
        rectTiles(11, 7, 1, 4),
        rectTiles(11, 14, 1, 3),
        // Right divider (x = 20) with wide 3-tile gaps at y=4..6 and y=11..13
        rectTiles(20, 1, 1, 3),
        rectTiles(20, 7, 1, 4),
        rectTiles(20, 14, 1, 3),
        // Horizontal left bay divider (y = 8) with 3-tile gap at x=5..7
        rectTiles(1, 8, 4, 1),
        rectTiles(8, 8, 3, 1),
        // Horizontal right bay divider (y = 8) with 3-tile gap at x=24..26
        rectTiles(21, 8, 3, 1),
        rectTiles(27, 8, 4, 1),
        // Decorative interior consoles (sprite collision obstacles)
        rectTiles(14, 3, 4, 1, "console"),
        rectTiles(14, 14, 4, 1, "console"),
      ],
      doors: [],
      hazards: [],
      switches: [],
      canisters: [],
      leaks: [
        { id: "L1", label: "Cryo Pipe", ...ptTiles(4.5, 3.5), guidedFirst: true },
        { id: "L2", label: "Solar Valve", ...ptTiles(27.5, 3.8) },
        { id: "L3", label: "Cargo Seal", ...ptTiles(4.5, 13.5) },
        { id: "L4", label: "Thruster Line", ...ptTiles(27.5, 13.5) },
      ],
    },

    // -----------------------------------------------------------------------
    // LEVEL 2: Switches + Strict Resource Cap
    // -----------------------------------------------------------------------
    {
      id: 2,
      name: "LVL 2 · REACTOR CORE",
      kicker: "SECTOR G0697 // STAGE 2 ALERT",
      title: "LOCKDOWN & STRICT CAP",
      brief:
        "Emergency bulkheads and plasma vents have locked down the Reactor Core. Flip colored switches to unlock bays and disable plasma hazards. Strict Cap: max 2 Sealant Canisters carried at once, exact 5 total!",
      o2Start: 90,
      timeLimit: 75,
      leakDrainRate: 0.42,
      sealDuration: 1.2,
      startingPatches: 1,
      patchCap: 2, // Strict carry cap!
      spawn: ptTiles(15.5, 9),
      roomLabels: [
        { text: "NW REACTOR", ...ptTiles(5.5, 2.0) },
        { text: "NORTH RELAY", ...ptTiles(16, 2.0) },
        { text: "EAST ENGINEERING", ...ptTiles(26, 2.0) },
        { text: "SW LIFE SUPPORT", ...ptTiles(5.5, 15.8) },
        { text: "SE COOLANT CORE", ...ptTiles(26, 15.8) },
      ],
      walls: [
        // Outer perimeter
        rectTiles(0, 0, 32, 1),
        rectTiles(0, 17, 32, 1),
        rectTiles(0, 1, 1, 16),
        rectTiles(31, 1, 1, 16),

        // NW Reactor enclosure: wall at x=10 (door at y=4..6), wall at y=9 (x=1..10)
        rectTiles(10, 1, 1, 3),
        rectTiles(10, 7, 1, 2),
        rectTiles(1, 9, 10, 1),

        // SW Life Support enclosure: wall at x=10 (open doorway at y=12..14)
        rectTiles(10, 10, 1, 2),
        rectTiles(10, 15, 1, 2),

        // East Engineering enclosure: wall at x=21 (door at y=4..6), wall at y=10 (x=21..30)
        rectTiles(21, 1, 1, 3),
        rectTiles(21, 7, 1, 3),
        rectTiles(21, 10, 10, 1),

        // SE Coolant Core enclosure: wall at x=21 (plasma doorway at y=12..14)
        rectTiles(21, 11, 1, 1),
        rectTiles(21, 15, 1, 2),

        // Central spine consoles for interesting routing
        rectTiles(14, 6, 1, 2, "console"),
        rectTiles(17, 11, 2, 1, "console"),
      ],
      doors: [
        {
          id: "DOOR_A",
          color: "#fbbf24",
          label: "A",
          rect: rectTiles(10, 4, 1, 3, "door"),
          open: false,
          openAnim: 0,
        },
        {
          id: "DOOR_B",
          color: "#38bdf8",
          label: "B",
          rect: rectTiles(21, 4, 1, 3, "door"),
          open: false,
          openAnim: 0,
        },
      ],
      hazards: [
        {
          id: "PLASMA_C",
          color: "#e879f9",
          label: "C",
          rect: rectTiles(21, 12, 1, 3, "hazard"),
          active: true,
        },
      ],
      switches: [
        {
          id: "SW_A",
          targetId: "DOOR_A",
          targetType: "door",
          color: "#fbbf24",
          code: "A",
          label: "Unlock NW Door A",
          ...ptTiles(12.5, 3.0),
          activated: false,
        },
        {
          id: "SW_B",
          targetId: "DOOR_B",
          targetType: "door",
          color: "#38bdf8",
          code: "B",
          label: "Unlock East Door B",
          ...ptTiles(15.5, 14.5),
          activated: false,
        },
        {
          id: "SW_C",
          targetId: "PLASMA_C",
          targetType: "hazard",
          color: "#e879f9",
          code: "C",
          label: "Cut Plasma Vent C",
          ...ptTiles(18.5, 2.5),
          activated: false,
        },
      ],
      canisters: [
        { id: "P1", ...ptTiles(13.0, 12.2), collected: false },
        { id: "P2", ...ptTiles(7.5, 2.6), collected: false },
        { id: "P3", ...ptTiles(19.0, 6.0), collected: false },
        { id: "P4", ...ptTiles(28.5, 2.5), collected: false },
      ],
      leaks: [
        { id: "L1", label: "Reactor Pipe", ...ptTiles(4.0, 4.0) },
        { id: "L2", label: "Life Support", ...ptTiles(4.0, 13.5) },
        { id: "L3", label: "Eng. Conduit N", ...ptTiles(25.5, 3.5) },
        { id: "L4", label: "Eng. Conduit S", ...ptTiles(28.0, 7.5) },
        { id: "L5", label: "Coolant Core", ...ptTiles(27.5, 13.5) },
      ],
    },
  ];

  // =========================================================================
  // GAME STATE & TOUCH INPUT
  // =========================================================================
  const keys = new Set();
  const touchInput = {
    moveX: 0,
    moveY: 0,
    interact: false,
    boost: false,
    active: false,
    joyPointerId: null,
    actionPointerId: null,
    boostPointerId: null,
  };
  let lastTime = performance.now();

  const hudCache = {
    level: "",
    o2Val: "",
    o2Width: "",
    o2State: "",
    leaks: "",
    patchesLabel: "",
    patches: "",
    patchesClass: "",
    timer: "",
    timerClass: "",
    score: "",
    banner: "",
    touchActionMode: "",
  };

  const staticCacheCanvas = document.createElement("canvas");
  staticCacheCanvas.width = CANVAS_W;
  staticCacheCanvas.height = CANVAS_H;
  const staticCtx = staticCacheCanvas.getContext("2d", { alpha: false });

  function roundRectPath(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function hapticPulse(ms) {
    if (touchInput.active && typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (_) {}
    }
  }

  const state = {
    mode: "BRIEFING", // BRIEFING | PLAYING | LEVEL_COMPLETE | VICTORY | GAME_OVER
    levelIndex: 0,
    score: 0,
    totalScore: 0,
    o2: 100,
    maxO2: 100,
    timer: 90,
    patches: 6,
    patchCap: null,
    sealDuration: 1.25,
    leakDrainRate: 0.42,

    player: {
      x: 480,
      y: 270,
      vx: 0,
      vy: 0,
      radius: 13,
      angle: 0,
      walkPhase: 0,
      speed: 215,
      boostSpeed: 300,
      thruster: 100,
      invulnTimer: 0,
      welding: false,
    },

    walls: [],
    doors: [],
    hazards: [],
    switches: [],
    canisters: [],
    leaks: [],
    roomLabels: [],

    particles: [],
    floatingTexts: [],
    stars: [],
    shakeTimer: 0,
    shakeMag: 0,
    clock: 0,

    // Level 1 guided tutorial tracking
    guidedStep: 0, // 0: move, 1: approach leak, 2: seal first leak, 3: clear remaining
    hasMoved: false,
    interactPressedLatch: false,
    loseReason: "",
    activeTarget: null,
  };

  // Pre-generate space starfield for viewports
  function initStars() {
    state.stars = [];
    for (let i = 0; i < 90; i++) {
      state.stars.push({
        x: Math.random() * CANVAS_W,
        y: Math.random() * CANVAS_H,
        r: 0.7 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 2.0,
      });
    }
  }
  initStars();

  // =========================================================================
  // LEVEL INITIALIZATION
  // =========================================================================
  function loadLevel(idx, preserveTotalScore = true) {
    const cfg = LEVEL_CONFIGS[idx];
    state.levelIndex = idx;
    if (!preserveTotalScore) {
      state.totalScore = 0;
    }
    state.score = 0;
    state.o2 = cfg.o2Start;
    state.maxO2 = 100;
    state.timer = cfg.timeLimit;
    state.patches = cfg.startingPatches;
    state.patchCap = cfg.patchCap;
    state.sealDuration = cfg.sealDuration;
    state.leakDrainRate = cfg.leakDrainRate;

    state.player.x = cfg.spawn.x;
    state.player.y = cfg.spawn.y;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.angle = 0;
    state.player.thruster = 100;
    state.player.invulnTimer = 0;
    state.player.welding = false;

    state.walls = cfg.walls.map((w) => ({ ...w }));
    state.doors = cfg.doors.map((d) => ({
      ...d,
      rect: { ...d.rect },
      open: false,
      openAnim: 0,
    }));
    state.hazards = cfg.hazards.map((h) => ({
      ...h,
      rect: { ...h.rect },
      active: true,
    }));
    state.switches = cfg.switches.map((s) => ({ ...s, activated: false }));
    state.canisters = cfg.canisters.map((c) => ({ ...c, collected: false }));
    state.leaks = cfg.leaks.map((l) => ({
      ...l,
      sealed: false,
      progress: 0,
      pulse: Math.random() * Math.PI * 2,
    }));
    state.roomLabels = cfg.roomLabels.map((r) => ({ ...r }));

    state.particles = [];
    state.floatingTexts = [];
    state.shakeTimer = 0;
    state.guidedStep = 0;
    state.hasMoved = false;
    state.loseReason = "";
    state.activeTarget = null;

    buildStaticLevelCache();
    updateHUD(true);
    updateGuidedBanner(true);
    updateTouchActionVisual();
  }

  function buildStaticLevelCache() {
    // Deep space background
    staticCtx.fillStyle = "#050914";
    staticCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle deck plating background inside outer hull
    staticCtx.fillStyle = "#0d1628";
    staticCtx.fillRect(TILE, TILE, CANVAS_W - TILE * 2, CANVAS_H - TILE * 2);

    // Deck tile grid lines
    staticCtx.strokeStyle = "rgba(56, 189, 248, 0.055)";
    staticCtx.lineWidth = 1;
    staticCtx.beginPath();
    for (let x = TILE; x <= CANVAS_W - TILE; x += TILE) {
      staticCtx.moveTo(x, TILE);
      staticCtx.lineTo(x, CANVAS_H - TILE);
    }
    for (let y = TILE; y <= CANVAS_H - TILE; y += TILE) {
      staticCtx.moveTo(TILE, y);
      staticCtx.lineTo(CANVAS_W - TILE, y);
    }
    staticCtx.stroke();

    // Subtle metallic cross rivets at every 2nd tile intersection
    staticCtx.fillStyle = "rgba(148, 175, 218, 0.09)";
    for (let x = TILE * 2; x < CANVAS_W - TILE; x += TILE * 2) {
      for (let y = TILE * 2; y < CANVAS_H - TILE; y += TILE * 2) {
        staticCtx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // Room labels
    staticCtx.font = "700 10px 'Segoe UI', sans-serif";
    staticCtx.textAlign = "center";
    staticCtx.textBaseline = "middle";
    staticCtx.fillStyle = "rgba(148, 175, 218, 0.34)";
    for (const lbl of state.roomLabels) {
      staticCtx.fillText(lbl.text, lbl.x, lbl.y);
    }

    // Static walls and console frames
    for (const w of state.walls) {
      if (w.kind === "console") {
        staticCtx.fillStyle = "#17253f";
        staticCtx.fillRect(w.x + 2, w.y + 2, w.w - 4, w.h - 4);
        staticCtx.strokeStyle = "#334d7a";
        staticCtx.lineWidth = 2;
        staticCtx.strokeRect(w.x + 2, w.y + 2, w.w - 4, w.h - 4);
      } else {
        staticCtx.fillStyle = "#1b2842";
        staticCtx.fillRect(w.x, w.y, w.w, w.h);
        staticCtx.strokeStyle = "#2f456e";
        staticCtx.lineWidth = 1.5;
        staticCtx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
        staticCtx.fillStyle = "rgba(148, 175, 218, 0.08)";
        staticCtx.fillRect(w.x + 3, w.y + 3, w.w - 6, Math.min(4, w.h - 6));
      }
    }
  }

  function showOverlay(mode) {
    state.mode = mode;
    overlay.classList.add("visible");
    overlayRules.classList.add("hidden");
    overlayStats.classList.add("hidden");
    btnSecondary.classList.add("hidden");
    overlayKicker.className = "overlay-kicker";

    const cfg = LEVEL_CONFIGS[state.levelIndex];

    if (mode === "BRIEFING") {
      overlayKicker.textContent = cfg.kicker;
      overlayTitle.textContent = cfg.title;
      overlayDesc.textContent = cfg.brief;
      overlayRules.classList.remove("hidden");
      btnPrimary.textContent = `START LEVEL ${cfg.id}`;
      if (cfg.id === 2) {
        btnSecondary.classList.remove("hidden");
        btnSecondary.textContent = "REPLAY LEVEL 1";
      }
    } else if (mode === "LEVEL_COMPLETE") {
      overlayKicker.textContent = "SECTOR G0697 // DECK STABILIZED";
      overlayKicker.classList.add("success");
      overlayTitle.textContent = "LEVEL 1 COMPLETE";
      overlayDesc.textContent =
        "All starter deck leaks sealed! Prepare for Stage 2: environmental bulkhead switches, plasma vents, and a strict sealant resource cap.";
      renderOverlayStats([
        { label: "O₂ SAVED", val: `${Math.ceil(state.o2)}%` },
        { label: "TIME LEFT", val: formatTime(state.timer) },
        { label: "TOTAL SCORE", val: state.totalScore },
      ]);
      btnPrimary.textContent = "PROCEED TO LEVEL 2";
      btnSecondary.classList.remove("hidden");
      btnSecondary.textContent = "REPLAY LEVEL 1";
    } else if (mode === "VICTORY") {
      overlayKicker.textContent = "MISSION ACCOMPLISHED // STATION SECURED";
      overlayKicker.classList.add("success");
      overlayTitle.textContent = "ALL LEAKS SEALED!";
      overlayDesc.textContent =
        "Outstanding engineering! You navigated Sector G0697 under strict resource caps and stabilized life support across both decks.";
      renderOverlayStats([
        { label: "FINAL O₂", val: `${Math.ceil(state.o2)}%` },
        { label: "TIME LEFT", val: formatTime(state.timer) },
        { label: "FINAL SCORE", val: state.totalScore },
      ]);
      btnPrimary.textContent = "PLAY AGAIN (LVL 1)";
    } else if (mode === "GAME_OVER") {
      overlayKicker.textContent = "CRITICAL FAILURE // DECOMPRESSION";
      overlayKicker.classList.add("danger");
      overlayTitle.textContent =
        state.loseReason === "TIMER" ? "HULL COLLAPSE" : "OXYGEN DEPLETED";
      overlayDesc.textContent =
        state.loseReason === "TIMER"
          ? "The structural integrity timer expired before every breach could be sealed."
          : "Cabin O₂ dropped to 0% before all leaks were sealed. Rapidly locate and prioritize nearby breaches!";
      const sealedCount = state.leaks.filter((l) => l.sealed).length;
      renderOverlayStats([
        { label: "SEALED", val: `${sealedCount} / ${state.leaks.length}` },
        { label: "O₂ LEVEL", val: `${Math.max(0, Math.ceil(state.o2))}%` },
        { label: "SCORE", val: state.totalScore },
      ]);
      btnPrimary.textContent = `RETRY LEVEL ${cfg.id}`;
      if (cfg.id === 2) {
        btnSecondary.classList.remove("hidden");
        btnSecondary.textContent = "RESTART FROM LVL 1";
      }
    }
  }

  function renderOverlayStats(items) {
    overlayStats.innerHTML = items
      .map(
        (it) => `
      <div class="overlay-stat-box">
        <span class="lbl">${it.label}</span>
        <span class="val">${it.val}</span>
      </div>`
      )
      .join("");
    overlayStats.classList.remove("hidden");
  }

  function hideOverlayAndPlay() {
    overlay.classList.remove("visible");
    state.mode = "PLAYING";
  }

  // =========================================================================
  // COLLISION & GEOMETRY HELPERS (Sprite Collision)
  // =========================================================================
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function dist(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  function circleIntersectsRect(cx, cy, r, rect) {
    const closestX = clamp(cx, rect.x, rect.x + rect.w);
    const closestY = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  function resolveCircleRect(circle, rect) {
    const closestX = clamp(circle.x, rect.x, rect.x + rect.w);
    const closestY = clamp(circle.y, rect.y, rect.y + rect.h);
    let dx = circle.x - closestX;
    let dy = circle.y - closestY;
    const d2 = dx * dx + dy * dy;

    if (d2 >= circle.radius * circle.radius) return false;

    if (d2 > 0.0001) {
      const d = Math.sqrt(d2);
      const overlap = circle.radius - d;
      circle.x += (dx / d) * overlap;
      circle.y += (dy / d) * overlap;
    } else {
      // Center is inside rect: push out along nearest edge
      const leftPen = circle.x - rect.x;
      const rightPen = rect.x + rect.w - circle.x;
      const topPen = circle.y - rect.y;
      const bottomPen = rect.y + rect.h - circle.y;
      const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
      if (minPen === leftPen) circle.x = rect.x - circle.radius;
      else if (minPen === rightPen) circle.x = rect.x + rect.w + circle.radius;
      else if (minPen === topPen) circle.y = rect.y - circle.radius;
      else circle.y = rect.y + rect.h + circle.radius;
    }
    return true;
  }

  function getSolidColliders() {
    const solids = [...state.walls];
    for (const d of state.doors) {
      if (!d.open || d.openAnim < 0.75) {
        solids.push(d.rect);
      }
    }
    return solids;
  }

  // =========================================================================
  // PARTICLES & FLOATING FEEDBACK
  // =========================================================================
  function spawnParticle(x, y, vx, vy, life, size, color, glow = false) {
    if (state.particles.length > 160) return;
    state.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, glow });
  }

  function addFloatingText(x, y, text, color = "#e6eefb") {
    state.floatingTexts.push({ x, y, text, color, life: 1.15, maxLife: 1.15 });
  }

  function triggerShake(mag, duration) {
    state.shakeMag = Math.max(state.shakeMag, mag);
    state.shakeTimer = Math.max(state.shakeTimer, duration);
  }

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  function update(dt, nowMs) {
    state.clock += dt;

    if (state.shakeTimer > 0) {
      state.shakeTimer = Math.max(0, state.shakeTimer - dt);
    }

    // Animate door sliding regardless of briefing
    for (const d of state.doors) {
      const target = d.open ? 1 : 0;
      d.openAnim += (target - d.openAnim) * Math.min(1, dt * 8);
    }

    // Emit subtle ambient leak particles even in background
    for (const l of state.leaks) {
      l.pulse += dt * 4.2;
      if (!l.sealed && Math.random() < dt * 18) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 55;
        spawnParticle(
          l.x + (Math.random() - 0.5) * 8,
          l.y + (Math.random() - 0.5) * 8,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          0.45 + Math.random() * 0.35,
          2.2 + Math.random() * 2.5,
          Math.random() < 0.3 ? "#bae6fd" : "#e0f2fe",
          true
        );
      }
    }

    // Update particles & floating texts
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 26 * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    if (state.mode !== "PLAYING") return;

    const p = state.player;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

    // 1. Movement & Thruster Boost (Keyboard + Virtual Touch Joystick)
    let mx = 0;
    let my = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;

    if (mx === 0 && my === 0 && (touchInput.moveX !== 0 || touchInput.moveY !== 0)) {
      mx = touchInput.moveX;
      my = touchInput.moveY;
    }

    const rawMag = Math.hypot(mx, my);
    const moving = rawMag > 0.01;
    let speedFactor = 0;
    if (moving) {
      state.hasMoved = true;
      if (rawMag > 1) {
        mx /= rawMag;
        my /= rawMag;
        speedFactor = 1;
      } else {
        // Normalize direction while preserving smooth analog throttle on joystick
        const dirX = mx / rawMag;
        const dirY = my / rawMag;
        speedFactor = Math.min(1, Math.max(0.35, rawMag));
        mx = dirX;
        my = dirY;
      }
      p.angle = Math.atan2(my, mx);
      p.walkPhase += dt * (8 + 4 * speedFactor);
    }

    const wantsBoost =
      (keys.has("ShiftLeft") || keys.has("ShiftRight") || touchInput.boost) &&
      moving &&
      p.thruster > 4;
    if (wantsBoost) {
      p.thruster = Math.max(0, p.thruster - 42 * dt);
      if (Math.random() < dt * 24) {
        spawnParticle(
          p.x - Math.cos(p.angle) * 12,
          p.y - Math.sin(p.angle) * 12,
          -Math.cos(p.angle) * 65 + (Math.random() - 0.5) * 25,
          -Math.sin(p.angle) * 65 + (Math.random() - 0.5) * 25,
          0.25,
          2.6,
          "#38bdf8",
          true
        );
      }
    } else {
      p.thruster = Math.min(100, p.thruster + 24 * dt);
    }

    const activeSpeed = (wantsBoost ? p.boostSpeed : p.speed) * speedFactor;
    p.vx = mx * activeSpeed;
    p.vy = my * activeSpeed;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // 2. Resolve Sprite Collisions against Walls & Closed Blast Doors
    const solids = getSolidColliders();
    for (let pass = 0; pass < 2; pass++) {
      for (const rect of solids) {
        resolveCircleRect(p, rect);
      }
    }

    // 3. Plasma Hazard Collision (Level 2)
    for (const haz of state.hazards) {
      if (!haz.active) continue;
      if (circleIntersectsRect(p.x, p.y, p.radius, haz.rect)) {
        resolveCircleRect(p, haz.rect);
        if (p.invulnTimer <= 0) {
          p.invulnTimer = 0.65;
          state.o2 = Math.max(0, state.o2 - 5);
          sfx.hazardHit();
          triggerShake(6, 0.22);
          addFloatingText(p.x, p.y - 18, "-5% O₂ PLASMA BURN!", "#f87171");
        }
      }
    }

    // 4. Sealant Canister Pickup (Strict Resource Cap check)
    for (const c of state.canisters) {
      if (c.collected) continue;
      if (dist(p.x, p.y, c.x, c.y) <= p.radius + 14) {
        if (state.patchCap !== null && state.patches >= state.patchCap) {
          if (Math.floor(state.clock * 2) !== Math.floor((state.clock - dt) * 2)) {
            addFloatingText(c.x, c.y - 16, `CAP FULL (${state.patches}/${state.patchCap})`, "#fbbf24");
          }
        } else {
          c.collected = true;
          state.patches += 1;
          sfx.pickup();
          addFloatingText(c.x, c.y - 14, "+1 SEALANT", "#34d399");
          for (let k = 0; k < 10; k++) {
            const ang = (Math.PI * 2 * k) / 10;
            spawnParticle(c.x, c.y, Math.cos(ang) * 70, Math.sin(ang) * 70, 0.35, 2.5, "#34d399", true);
          }
        }
      }
    }

    // 5. Identify Nearest Interactable Target (Leak or Switch)
    let nearestTarget = null;
    let nearestDist = 48;

    for (const l of state.leaks) {
      if (l.sealed) continue;
      const d = dist(p.x, p.y, l.x, l.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestTarget = { type: "leak", obj: l, dist: d };
      }
    }
    for (const sw of state.switches) {
      if (sw.activated) continue;
      const d = dist(p.x, p.y, sw.x, sw.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestTarget = { type: "switch", obj: sw, dist: d };
      }
    }
    state.activeTarget = nearestTarget;
    updateTouchActionVisual();

    // 6. Interaction Handling (Hold Space / E / Touch Seal Button)
    const holdingInteract = keys.has("Space") || keys.has("KeyE") || touchInput.interact;
    p.welding = false;

    if (holdingInteract && nearestTarget) {
      if (nearestTarget.type === "switch") {
        if (!state.interactPressedLatch) {
          state.interactPressedLatch = true;
          activateSwitch(nearestTarget.obj);
        }
      } else if (nearestTarget.type === "leak") {
        const leak = nearestTarget.obj;
        if (state.patches <= 0) {
          if (!state.interactPressedLatch) {
            state.interactPressedLatch = true;
            sfx.noAmmo();
            addFloatingText(p.x, p.y - 20, "NO SEALANT! GRAB GREEN POD", "#fbbf24");
          }
        } else {
          p.welding = true;
          p.angle = Math.atan2(leak.y - p.y, leak.x - p.x);
          leak.progress += dt / state.sealDuration;
          sfx.weldTick(nowMs);

          // Welding spark particles
          if (Math.random() < dt * 45) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 60 + Math.random() * 110;
            spawnParticle(
              leak.x,
              leak.y,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd,
              0.22 + Math.random() * 0.15,
              2.2,
              Math.random() < 0.5 ? "#fbbf24" : "#fef08a",
              true
            );
          }

          if (leak.progress >= 1) {
            completeSeal(leak);
          }
        }
      }
    } else {
      state.interactPressedLatch = false;
    }

    // Gentle decay on unfinished leaks when player steps away
    for (const l of state.leaks) {
      if (!l.sealed && (!p.welding || state.activeTarget?.obj !== l)) {
        l.progress = Math.max(0, l.progress - dt * 0.35);
      }
    }

    // 7. Oxygen Depletion & Timer Countdown
    const activeLeaks = state.leaks.filter((l) => !l.sealed).length;
    const drainPerSec = activeLeaks * state.leakDrainRate;
    state.o2 = Math.max(0, state.o2 - drainPerSec * dt);
    state.timer = Math.max(0, state.timer - dt);

    if (state.o2 > 0 && state.o2 <= 30) {
      sfx.lowO2Alarm(nowMs);
    }

    // 8. Guided Step Progression (Level 1)
    updateGuidedBanner();

    // 9. Win / Lose Checks
    if (activeLeaks === 0) {
      handleLevelWin();
      return;
    }
    if (state.o2 <= 0) {
      state.loseReason = "O2";
      sfx.gameOver();
      showOverlay("GAME_OVER");
      return;
    }
    if (state.timer <= 0) {
      state.loseReason = "TIMER";
      sfx.gameOver();
      showOverlay("GAME_OVER");
      return;
    }

    updateHUD();
  }

  function activateSwitch(sw) {
    sw.activated = true;
    sfx.switchFlip();
    hapticPulse(18);
    state.score += 75;
    state.totalScore += 75;
    triggerShake(3, 0.14);

    if (sw.targetType === "door") {
      const door = state.doors.find((d) => d.id === sw.targetId);
      if (door) {
        door.open = true;
        addFloatingText(sw.x, sw.y - 16, `DOOR ${sw.code} UNLOCKED (+75)`, sw.color);
      }
    } else if (sw.targetType === "hazard") {
      const haz = state.hazards.find((h) => h.id === sw.targetId);
      if (haz) {
        haz.active = false;
        addFloatingText(sw.x, sw.y - 16, `PLASMA ${sw.code} DISABLED (+75)`, sw.color);
      }
    }

    for (let k = 0; k < 12; k++) {
      const ang = (Math.PI * 2 * k) / 12;
      spawnParticle(sw.x, sw.y, Math.cos(ang) * 75, Math.sin(ang) * 75, 0.35, 2.5, sw.color, true);
    }
  }

  function completeSeal(leak) {
    leak.sealed = true;
    leak.progress = 1;
    state.patches = Math.max(0, state.patches - 1);
    const bonus = 250 + Math.round(state.o2 * 1.5);
    state.score += bonus;
    state.totalScore += bonus;

    sfx.sealComplete();
    hapticPulse(22);
    triggerShake(4, 0.16);
    addFloatingText(leak.x, leak.y - 18, `SEALED! +${bonus}`, "#34d399");

    for (let k = 0; k < 18; k++) {
      const ang = (Math.PI * 2 * k) / 18;
      const spd = 45 + Math.random() * 85;
      spawnParticle(leak.x, leak.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 0.45, 3, "#34d399", true);
    }
  }

  function handleLevelWin() {
    const o2Bonus = Math.round(state.o2 * 12);
    const timeBonus = Math.round(state.timer * 8);
    state.score += o2Bonus + timeBonus;
    state.totalScore += o2Bonus + timeBonus;
    updateHUD();
    sfx.levelWin();

    if (state.levelIndex < LEVEL_CONFIGS.length - 1) {
      showOverlay("LEVEL_COMPLETE");
    } else {
      showOverlay("VICTORY");
    }
  }

  function updateTouchActionVisual() {
    let mode = "default";
    if (state.mode === "PLAYING" && state.activeTarget) {
      if (state.activeTarget.type === "leak") mode = "leak";
      else if (state.activeTarget.type === "switch") mode = "switch";
    }
    if (hudCache.touchActionMode === mode) return;
    hudCache.touchActionMode = mode;

    btnTouchAction.classList.remove("ready-leak", "ready-switch");
    if (mode === "leak") {
      btnTouchAction.classList.add("ready-leak");
      touchActionTitle.textContent = "SEAL";
      touchActionSub.textContent = "HOLD NOW";
    } else if (mode === "switch") {
      btnTouchAction.classList.add("ready-switch");
      touchActionTitle.textContent = "FLIP";
      touchActionSub.textContent = "TAP NOW";
    } else {
      touchActionTitle.textContent = "SEAL";
      touchActionSub.textContent = "HOLD / FLIP";
    }
  }

  function updateGuidedBanner(force = false) {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    const sealedCount = state.leaks.filter((l) => l.sealed).length;
    const remaining = state.leaks.length - sealedCount;
    const isTouch = touchInput.active || window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    let text = "";

    if (cfg.id === 1) {
      const nearFirst =
        state.activeTarget && state.activeTarget.type === "leak";
      if (!state.hasMoved && sealedCount === 0) {
        text = isTouch
          ? "Step 1/3: Drag the left Joystick to move your Engineer across the deck."
          : "Step 1/3: Use WASD or Arrow Keys to move your Engineer across the deck.";
      } else if (sealedCount === 0 && !nearFirst) {
        text =
          "Step 2/3: Follow the cyan guide arrow & pulsing pings to locate the first hull leak.";
      } else if (sealedCount === 0 && nearFirst) {
        text = isTouch
          ? "Step 3/3: Hold the SEAL button while standing by the leak to weld it shut!"
          : "Step 3/3: Hold [SPACE] or [E] while standing by the leak to weld it shut!";
      } else {
        text = `Great! Locate and seal ${remaining} remaining leak${remaining === 1 ? "" : "s"} before O₂ hits 0%!`;
      }
    } else {
      if (state.patches === 0 && remaining > 0) {
        text =
          "Out of Sealant! Collect a green Sealant Canister (Suit Carry Cap: 2 max).";
      } else {
        text = `Stage 2: Flip colored switches to open doors & cut plasma. ${remaining} leak${remaining === 1 ? "" : "s"} left (Cap: ${state.patches}/2).`;
      }
    }

    if (force || hudCache.banner !== text) {
      hudCache.banner = text;
      guidedBanner.textContent = text;
    }
  }

  // =========================================================================
  // HUD UPDATES (Dirty-checked to avoid DOM thrashing on mobile)
  // =========================================================================
  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function updateHUD(force = false) {
    const cfg = LEVEL_CONFIGS[state.levelIndex];
    if (force || hudCache.level !== cfg.name) {
      hudCache.level = cfg.name;
      hudLevel.textContent = cfg.name;
    }

    const o2Pct = Math.max(0, Math.min(100, state.o2));
    const o2Str = `${Math.ceil(o2Pct)}%`;
    const o2Width = `${o2Pct.toFixed(1)}%`;
    const o2State = o2Pct <= 28 ? "danger" : o2Pct <= 55 ? "warn" : "ok";

    if (force || hudCache.o2Val !== o2Str) {
      hudCache.o2Val = o2Str;
      hudO2Val.textContent = o2Str;
    }
    if (force || hudCache.o2Width !== o2Width) {
      hudCache.o2Width = o2Width;
      hudO2Fill.style.width = o2Width;
    }
    if (force || hudCache.o2State !== o2State) {
      hudCache.o2State = o2State;
      hudO2Fill.classList.remove("warn", "danger");
      hudO2Card.classList.remove("critical");
      if (o2State === "danger") {
        hudO2Fill.classList.add("danger");
        hudO2Card.classList.add("critical");
      } else if (o2State === "warn") {
        hudO2Fill.classList.add("warn");
      }
    }

    const sealed = state.leaks.filter((l) => l.sealed).length;
    const leaksStr = `${sealed} / ${state.leaks.length}`;
    if (force || hudCache.leaks !== leaksStr) {
      hudCache.leaks = leaksStr;
      hudLeaks.textContent = leaksStr;
    }

    const pLabel = state.patchCap !== null ? "SEALANT CAP" : "SEALANT";
    const pVal =
      state.patchCap !== null
        ? `${state.patches} / ${state.patchCap}`
        : `${state.patches}`;
    const pClass =
      state.patchCap !== null && state.patches === 0
        ? "stat-value accent-red"
        : "stat-value accent-amber";

    if (force || hudCache.patchesLabel !== pLabel) {
      hudCache.patchesLabel = pLabel;
      hudPatchesLabel.textContent = pLabel;
    }
    if (force || hudCache.patches !== pVal) {
      hudCache.patches = pVal;
      hudPatches.textContent = pVal;
    }
    if (force || hudCache.patchesClass !== pClass) {
      hudCache.patchesClass = pClass;
      hudPatches.className = pClass;
    }

    const timerStr = formatTime(state.timer);
    const timerCls = state.timer <= 15 ? "stat-value accent-red" : "stat-value";
    if (force || hudCache.timer !== timerStr) {
      hudCache.timer = timerStr;
      hudTimer.textContent = timerStr;
    }
    if (force || hudCache.timerClass !== timerCls) {
      hudCache.timerClass = timerCls;
      hudTimer.className = timerCls;
    }

    const scoreStr = state.totalScore.toLocaleString();
    if (force || hudCache.score !== scoreStr) {
      hudCache.score = scoreStr;
      hudScore.textContent = scoreStr;
    }
  }

  // =========================================================================
  // RENDERING (2D HTML5 Canvas)
  // =========================================================================
  function render() {
    ctx.save();

    // Screen shake offset
    if (state.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * state.shakeMag * 2;
      const sy = (Math.random() - 0.5) * state.shakeMag * 2;
      ctx.translate(sx, sy);
    }

    // 1. Cached Space, Deck Floor, Room Labels & Static Bulkhead Walls
    ctx.drawImage(staticCacheCanvas, 0, 0);

    // 2. Floor Conduits connecting Switches -> Doors / Hazards (Level 2)
    drawFloorConduits();

    // 3. Dynamic Console LEDs & Viewport Twinkling Stars
    drawDynamicWallDetails();

    // 4. Blast Doors & Plasma Hazards
    drawDoorsAndHazards();

    // 6. Interactables: Canisters, Switches, Leaks
    drawCanisters();
    drawSwitches();
    drawLeaks();

    // 7. Player Engineer Sprite
    drawPlayer();

    // 8. Particles & Floating Texts
    drawParticles();
    drawFloatingTexts();

    // 9. Guided Waypoint / Locator Indicator
    drawLocatorArrows();

    // 10. Low O2 Critical Vignette
    if (state.mode === "PLAYING" && state.o2 <= 30) {
      const pulse = 0.16 + 0.14 * Math.sin(state.clock * 7);
      const grad = ctx.createRadialGradient(
        CANVAS_W / 2,
        CANVAS_H / 2,
        CANVAS_H * 0.3,
        CANVAS_W / 2,
        CANVAS_H / 2,
        CANVAS_W * 0.65
      );
      grad.addColorStop(0, "rgba(239, 68, 68, 0)");
      grad.addColorStop(1, `rgba(239, 68, 68, ${pulse.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    ctx.restore();
  }

  function drawFloorConduits() {
    for (const sw of state.switches) {
      let targetPos = null;
      if (sw.targetType === "door") {
        const d = state.doors.find((dr) => dr.id === sw.targetId);
        if (d) targetPos = { x: d.rect.x + d.rect.w / 2, y: d.rect.y + d.rect.h / 2 };
      } else {
        const h = state.hazards.find((hz) => hz.id === sw.targetId);
        if (h) targetPos = { x: h.rect.x + h.rect.w / 2, y: h.rect.y + h.rect.h / 2 };
      }
      if (!targetPos) continue;

      ctx.save();
      ctx.strokeStyle = sw.activated ? "#34d399" : sw.color;
      ctx.globalAlpha = sw.activated ? 0.5 : 0.38;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -state.clock * 24;
      ctx.beginPath();
      ctx.moveTo(sw.x, sw.y);
      ctx.lineTo(targetPos.x, sw.y);
      ctx.lineTo(targetPos.x, targetPos.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawDynamicWallDetails() {
    // Viewport starlight strips embedded in outer top/bottom walls
    const viewports = [
      { x: 110, y: 5, w: 160, h: 18 },
      { x: 400, y: 5, w: 160, h: 18 },
      { x: 690, y: 5, w: 160, h: 18 },
      { x: 110, y: CANVAS_H - 23, w: 160, h: 18 },
      { x: 400, y: CANVAS_H - 23, w: 160, h: 18 },
      { x: 690, y: CANVAS_H - 23, w: 160, h: 18 },
    ];

    for (const w of state.walls) {
      if (w.kind === "console") {
        // Blinking console lights
        const cols = Math.max(1, Math.floor(w.w / 26));
        for (let i = 0; i < cols; i++) {
          const lx = w.x + 12 + i * 26;
          const ly = w.y + w.h / 2 - 3;
          ctx.fillStyle = Math.floor(state.clock * 2 + i) % 2 === 0 ? "#38bdf8" : "#1e3a5f";
          ctx.fillRect(lx, ly, 12, 6);
        }
      }
    }

    // Draw twinkling starfield inside outer hull viewports
    for (const vp of viewports) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(vp.x, vp.y, vp.w, vp.h);
      ctx.clip();
      ctx.fillStyle = "#03060f";
      ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
      for (const st of state.stars) {
        const sy = (st.y % vp.h) + vp.y;
        if (st.x >= vp.x && st.x <= vp.x + vp.w) {
          const alpha = 0.45 + 0.55 * Math.sin(state.clock * st.speed + st.phase);
          ctx.fillStyle = `rgba(226, 240, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(st.x, sy, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(vp.x, vp.y, vp.w, vp.h);
      ctx.restore();
    }
  }

  function drawDoorsAndHazards() {
    for (const d of state.doors) {
      const r = d.rect;
      const slide = (r.h / 2) * d.openAnim;

      // Top and bottom sliding blast door halves
      const topH = Math.max(4, r.h / 2 - slide);
      const botH = Math.max(4, r.h / 2 - slide);

      ctx.fillStyle = "#162238";
      ctx.fillRect(r.x + 2, r.y, r.w - 4, topH);
      ctx.fillRect(r.x + 2, r.y + r.h - botH, r.w - 4, botH);

      ctx.strokeStyle = d.open ? "#34d399" : d.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 3, r.y + 1, r.w - 6, topH - 1);
      ctx.strokeRect(r.x + 3, r.y + r.h - botH, r.w - 6, botH - 1);

      if (!d.open) {
        ctx.fillStyle = d.color;
        ctx.font = "800 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(d.label, r.x + r.w / 2, r.y + r.h / 2);
      }
    }

    for (const h of state.hazards) {
      const r = h.rect;
      // Nozzle caps top & bottom
      ctx.fillStyle = "#2b1d36";
      ctx.fillRect(r.x + 4, r.y, r.w - 8, 7);
      ctx.fillRect(r.x + 4, r.y + r.h - 7, r.w - 8, 7);

      if (h.active) {
        const flicker = 0.65 + 0.35 * Math.sin(state.clock * 22);
        ctx.save();
        // Fast outer glow stroke (zero shadowBlur for smooth mobile FPS)
        ctx.strokeStyle = h.color;
        ctx.globalAlpha = flicker * 0.35;
        ctx.lineWidth = 13;
        ctx.beginPath();
        ctx.moveTo(r.x + r.w / 2, r.y + 7);
        ctx.lineTo(r.x + r.w / 2, r.y + r.h - 7);
        ctx.stroke();

        ctx.globalAlpha = flicker;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(r.x + r.w / 2, r.y + 7);
        ctx.lineTo(r.x + r.w / 2, r.y + r.h - 7);
        ctx.stroke();

        ctx.strokeStyle = "#fdf4ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r.x + r.w / 2 + Math.sin(state.clock * 35) * 2, r.y + 7);
        ctx.lineTo(r.x + r.w / 2 - Math.cos(state.clock * 35) * 2, r.y + r.h - 7);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(52, 211, 153, 0.25)";
        ctx.font = "700 9px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("SAFE", r.x + r.w / 2, r.y + r.h / 2);
      }
    }
  }

  function drawCanisters() {
    for (const c of state.canisters) {
      if (c.collected) continue;
      const bob = Math.sin(state.clock * 4 + c.x) * 2.5;
      ctx.save();
      ctx.translate(c.x, c.y + bob);

      // Soft aura
      ctx.fillStyle = "rgba(52, 211, 153, 0.18)";
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();

      // Canister body
      ctx.fillStyle = "#10b981";
      ctx.strokeStyle = "#a7f3d0";
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, -7, -10, 14, 20, 4);
      ctx.fill();
      ctx.stroke();

      // Cap & stripe
      ctx.fillStyle = "#064e3b";
      ctx.fillRect(-5, -12, 10, 4);
      ctx.fillStyle = "#ecfdf5";
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
  }

  function drawSwitches() {
    for (const sw of state.switches) {
      const isTargeted =
        state.activeTarget && state.activeTarget.type === "switch" && state.activeTarget.obj === sw;

      ctx.save();
      ctx.translate(sw.x, sw.y);

      if (!sw.activated) {
        const pulse = 0.25 + 0.18 * Math.sin(state.clock * 5);
        ctx.fillStyle = sw.color;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Console pedestal
      ctx.fillStyle = "#142038";
      ctx.strokeStyle = sw.activated ? "#34d399" : sw.color;
      ctx.lineWidth = isTargeted ? 3 : 2;
      roundRectPath(ctx, -13, -13, 26, 26, 5);
      ctx.fill();
      ctx.stroke();

      // Code text
      ctx.fillStyle = sw.activated ? "#34d399" : sw.color;
      ctx.font = "800 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sw.activated ? "ON" : sw.code, 0, 0);

      if (isTargeted && !sw.activated) {
        drawPromptBadge(0, -24, "[SPACE / E] FLIP", sw.color);
      }

      ctx.restore();
    }
  }

  function drawLeaks() {
    for (const l of state.leaks) {
      const isTargeted =
        state.activeTarget && state.activeTarget.type === "leak" && state.activeTarget.obj === l;

      ctx.save();
      ctx.translate(l.x, l.y);

      if (!l.sealed) {
        // Expanding pressure / acoustic scanner ping rings
        const ringT = (state.clock * 0.9 + l.pulse * 0.15) % 1;
        ctx.strokeStyle = `rgba(248, 113, 113, ${(1 - ringT) * 0.55})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 14 + ringT * 26, 0, Math.PI * 2);
        ctx.stroke();

        // Rupture plate
        ctx.fillStyle = "#26121b";
        ctx.strokeStyle = isTargeted ? "#fbbf24" : "#f87171";
        ctx.lineWidth = isTargeted ? 3 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Jagged crack icon
        ctx.strokeStyle = "#bae6fd";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-7, -5);
        ctx.lineTo(-1, -1);
        ctx.lineTo(-4, 4);
        ctx.lineTo(6, 7);
        ctx.moveTo(2, -7);
        ctx.lineTo(-1, -1);
        ctx.lineTo(7, -1);
        ctx.stroke();

        // Weld progress ring
        if (l.progress > 0) {
          ctx.strokeStyle = "#34d399";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * l.progress);
          ctx.stroke();
        }

        if (isTargeted) {
          const msg = state.patches > 0 ? "HOLD [SPACE/E] SEAL" : "NO SEALANT!";
          const col = state.patches > 0 ? "#38bdf8" : "#fbbf24";
          drawPromptBadge(0, -28, msg, col);
        }
      } else {
        // Welded Steel Patch
        ctx.fillStyle = "#0f2922";
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 2;
        roundRectPath(ctx, -12, -12, 24, 24, 4);
        ctx.fill();
        ctx.stroke();

        // Corner rivets + checkmark
        ctx.fillStyle = "#34d399";
        ctx.fillRect(-9, -9, 3, 3);
        ctx.fillRect(6, -9, 3, 3);
        ctx.fillRect(-9, 6, 3, 3);
        ctx.fillRect(6, 6, 3, 3);

        ctx.strokeStyle = "#a7f3d0";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(-1, 4);
        ctx.lineTo(6, -4);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawPromptBadge(x, y, text, color) {
    ctx.save();
    ctx.font = "800 10px 'Segoe UI', sans-serif";
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = "rgba(8, 13, 26, 0.92)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, x - w / 2, y - 10, w, 20, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawPlayer() {
    const p = state.player;

    // Welding beam to active leak (fast layered stroke instead of shadowBlur)
    if (p.welding && state.activeTarget && state.activeTarget.type === "leak") {
      const leak = state.activeTarget.obj;
      const sx = p.x + Math.cos(p.angle) * 14;
      const sy = p.y + Math.sin(p.angle) * 14;
      const ex = leak.x + (Math.random() - 0.5) * 4;
      const ey = leak.y + (Math.random() - 0.5) * 4;
      ctx.save();
      ctx.strokeStyle = "rgba(245, 158, 11, 0.35)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    // Invulnerability flash
    if (p.invulnTimer > 0 && Math.floor(state.clock * 18) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    ctx.rotate(p.angle);

    // Subtle walk bob for boots/thruster pack
    const step = Math.sin(p.walkPhase) * 2.2;

    // Backpack O2 / Sealant Pack
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, -14, -8, 7, 16, 3);
    ctx.fill();
    ctx.stroke();

    // Sealant charge pips on backpack
    const pips = Math.min(3, state.patches);
    for (let i = 0; i < pips; i++) {
      ctx.fillStyle = "#34d399";
      ctx.fillRect(-12, -5 + i * 4, 3, 2.5);
    }

    // Suit shoulders / torso
    ctx.fillStyle = "#e2e8f0";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 12 + step * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Welding Torch Arm
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(4, 7, 11, 4);
    ctx.fillStyle = p.welding ? "#fbbf24" : "#38bdf8";
    ctx.fillRect(13, 7, 4, 4);

    // Helmet & Visor
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(2, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath();
    ctx.arc(4.5, 0, 5.5, -Math.PI * 0.48, Math.PI * 0.48);
    ctx.fill();

    // Visor glint
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.beginPath();
    ctx.arc(5.5, -2, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Thruster bar floating neatly below player when boosting/recharging
    if (p.thruster < 99) {
      const bw = 26;
      const bx = p.x - bw / 2;
      const by = p.y + 18;
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(bx, by, (bw * p.thruster) / 100, 4);
    }
  }

  function drawParticles() {
    for (const pt of state.particles) {
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      const r = pt.size * (0.4 + 0.6 * alpha);
      ctx.fillStyle = pt.color;
      if (pt.glow) {
        ctx.globalAlpha = alpha * 0.25;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloatingTexts() {
    ctx.font = "800 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const ft of state.floatingTexts) {
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#040812";
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function drawLocatorArrows() {
    if (state.mode !== "PLAYING") return;
    const p = state.player;
    const cfg = LEVEL_CONFIGS[state.levelIndex];

    // If out of patches in Level 2, point to nearest canister
    if (state.patches === 0) {
      let bestCan = null;
      let bestD = Infinity;
      for (const c of state.canisters) {
        if (c.collected) continue;
        const d = dist(p.x, p.y, c.x, c.y);
        if (d < bestD) {
          bestD = d;
          bestCan = c;
        }
      }
      if (bestCan && bestD > 42) {
        drawDirectionArrow(p.x, p.y, bestCan.x, bestCan.y, "#34d399", 36);
      }
      return;
    }

    // In Level 1, highlight the guided first leak prominently, then nearest unsealed leaks
    let targetLeaks = state.leaks.filter((l) => !l.sealed);
    if (cfg.id === 1) {
      const guided = targetLeaks.find((l) => l.guidedFirst);
      if (guided) targetLeaks = [guided];
    }

    for (const l of targetLeaks) {
      const d = dist(p.x, p.y, l.x, l.y);
      if (d > 58) {
        drawDirectionArrow(
          p.x,
          p.y,
          l.x,
          l.y,
          cfg.id === 1 && l.guidedFirst ? "#38bdf8" : "rgba(248, 113, 113, 0.78)",
          34
        );
      }
    }
  }

  function drawDirectionArrow(px, py, tx, ty, color, radius) {
    const ang = Math.atan2(ty - py, tx - px);
    const ax = px + Math.cos(ang) * radius;
    const ay = py + Math.sin(ang) * radius;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-4, -5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // =========================================================================
  // MAIN LOOP & INPUT EVENTS
  // =========================================================================
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt, now);
    render();
    requestAnimationFrame(loop);
  }

  function activateTouchMode() {
    if (!touchInput.active) {
      touchInput.active = true;
      gameShell.classList.add("touch-active");
      updateGuidedBanner(true);
    }
  }

  function resetTouchInputs() {
    touchInput.moveX = 0;
    touchInput.moveY = 0;
    touchInput.interact = false;
    touchInput.boost = false;
    touchInput.joyPointerId = null;
    touchInput.actionPointerId = null;
    touchInput.boostPointerId = null;
    touchJoystick.classList.remove("engaged");
    joystickNub.style.transform = "translate3d(0px, 0px, 0px)";
    btnTouchAction.classList.remove("pressed");
    btnTouchBoost.classList.remove("pressed");
  }

  function updateJoystickFromPoint(clientX, clientY) {
    const rect = touchJoystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxDist = Math.max(24, rect.width * 0.34);

    let dx = clientX - cx;
    let dy = clientY - cy;
    const distFromCenter = Math.hypot(dx, dy);

    if (distFromCenter > maxDist) {
      dx = (dx / distFromCenter) * maxDist;
      dy = (dy / distFromCenter) * maxDist;
    }

    joystickNub.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;

    const normX = dx / maxDist;
    const normY = dy / maxDist;
    const normMag = Math.hypot(normX, normY);
    if (normMag < 0.14) {
      touchInput.moveX = 0;
      touchInput.moveY = 0;
    } else {
      touchInput.moveX = normX;
      touchInput.moveY = normY;
    }
  }

  // Virtual Joystick Pointer Events (supports multi-touch simultaneously with buttons)
  touchJoystick.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    sfx.unlock();
    activateTouchMode();
    if (touchInput.joyPointerId !== null) return;
    touchInput.joyPointerId = e.pointerId;
    touchJoystick.classList.add("engaged");
    try {
      touchJoystick.setPointerCapture(e.pointerId);
    } catch (_) {}
    updateJoystickFromPoint(e.clientX, e.clientY);
  });

  window.addEventListener("pointermove", (e) => {
    if (e.pointerId === touchInput.joyPointerId) {
      e.preventDefault();
      updateJoystickFromPoint(e.clientX, e.clientY);
    }
  }, { passive: false });

  function handlePointerRelease(e) {
    if (e.pointerId === touchInput.joyPointerId) {
      touchInput.joyPointerId = null;
      touchInput.moveX = 0;
      touchInput.moveY = 0;
      touchJoystick.classList.remove("engaged");
      joystickNub.style.transform = "translate3d(0px, 0px, 0px)";
    }
    if (e.pointerId === touchInput.actionPointerId) {
      touchInput.actionPointerId = null;
      touchInput.interact = false;
      btnTouchAction.classList.remove("pressed");
    }
    if (e.pointerId === touchInput.boostPointerId) {
      touchInput.boostPointerId = null;
      touchInput.boost = false;
      btnTouchBoost.classList.remove("pressed");
    }
  }

  window.addEventListener("pointerup", handlePointerRelease);
  window.addEventListener("pointercancel", handlePointerRelease);

  btnTouchAction.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    sfx.unlock();
    activateTouchMode();
    touchInput.actionPointerId = e.pointerId;
    touchInput.interact = true;
    btnTouchAction.classList.add("pressed");
    try {
      btnTouchAction.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  btnTouchBoost.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    sfx.unlock();
    activateTouchMode();
    touchInput.boostPointerId = e.pointerId;
    touchInput.boost = true;
    btnTouchBoost.classList.add("pressed");
    try {
      btnTouchBoost.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  // Prevent context menu / accidental zoom gestures on mobile touch controls & canvas
  [canvas, touchJoystick, btnTouchAction, btnTouchBoost].forEach((el) => {
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  });
  document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });

  window.addEventListener("pointerdown", (e) => {
    sfx.unlock();
    if (e.pointerType === "touch") {
      activateTouchMode();
    }
  }, { passive: true });

  window.addEventListener("keydown", (e) => {
    sfx.unlock();
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);

    if (e.code === "KeyR" && !e.repeat) {
      restartCurrentLevel();
    } else if (e.code === "Enter" && !e.repeat && state.mode !== "PLAYING") {
      handlePrimaryAction();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
    resetTouchInputs();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      keys.clear();
      resetTouchInputs();
    }
  });

  function restartCurrentLevel() {
    sfx.unlock();
    resetTouchInputs();
    if (state.levelIndex === 0) {
      loadLevel(0, false);
    } else {
      state.totalScore = Math.max(0, state.totalScore - state.score);
      loadLevel(state.levelIndex, true);
    }
    hideOverlayAndPlay();
  }

  function handlePrimaryAction() {
    sfx.unlock();
    if (state.mode === "BRIEFING") {
      hideOverlayAndPlay();
    } else if (state.mode === "LEVEL_COMPLETE") {
      loadLevel(1, true);
      showOverlay("BRIEFING");
    } else if (state.mode === "VICTORY") {
      loadLevel(0, false);
      showOverlay("BRIEFING");
    } else if (state.mode === "GAME_OVER") {
      restartCurrentLevel();
    }
  }

  function handleSecondaryAction() {
    sfx.unlock();
    loadLevel(0, false);
    showOverlay("BRIEFING");
  }

  btnPrimary.addEventListener("click", handlePrimaryAction);
  btnSecondary.addEventListener("click", handleSecondaryAction);
  btnRestart.addEventListener("click", restartCurrentLevel);

  btnMute.addEventListener("click", () => {
    sfx.muted = !sfx.muted;
    if (!sfx.muted) sfx.unlock();
    btnMute.textContent = sfx.muted ? "SOUND: OFF" : "SOUND: ON";
  });

  // Boot Game
  loadLevel(0, false);
  showOverlay("BRIEFING");
  requestAnimationFrame(loop);
})();
