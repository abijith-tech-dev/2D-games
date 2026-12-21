(() => {
  "use strict";

  const CANVAS_W = 1024;
  const CANVAS_H = 576;

  // Player physics tuned to match level geometry
  const PLAYER_W = 28;
  const PLAYER_H = 38;
  const GRAVITY = 1450;
  const MAX_FALL_SPEED = 780;
  const MOVE_SPEED = 265;
  const GROUND_ACCEL = 2200;
  const AIR_ACCEL = 1550;
  const JUMP_VY = -560;
  const COYOTE_TIME = 0.1;
  const JUMP_BUFFER_TIME = 0.11;

  // Bubble constants
  const BUBBLE_W = 74;
  const BUBBLE_H = 24;
  const BUBBLE_COOLDOWN = 0.18;

  const STATES = {
    MENU: "MENU",
    LEVEL_SELECT: "LEVEL_SELECT",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
    VICTORY: "VICTORY"
  };

  // DOM References
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

  function resizeCanvasForDisplay() {
    const pixelRatio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const pixelWidth = Math.round(CANVAS_W * pixelRatio);
    const pixelHeight = Math.round(CANVAS_H * pixelRatio);

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  const gameFrame = document.getElementById("game-frame");
  const touchControls = document.getElementById("touch-controls");
  const touchLeftBtn = document.getElementById("touch-left");
  const touchRightBtn = document.getElementById("touch-right");
  const touchJumpBtn = document.getElementById("touch-jump");
  const touchBubbleBtn = document.getElementById("touch-bubble");

  const hud = document.getElementById("hud");
  const gameAnnouncer = document.getElementById("game-announcer");
  const hudLevel = document.getElementById("hud-level");
  const hudHearts = document.getElementById("hud-hearts");
  const hudBubblesIcons = document.getElementById("hud-bubbles-icons");
  const hudBubblesText = document.getElementById("hud-bubbles-text");
  const bubblesPill = document.querySelector(".bubbles-pill");
  const hudTimerPill = document.getElementById("hud-timer-pill");
  const hudTimer = document.getElementById("hud-timer");
  const hudScore = document.getElementById("hud-score");

  const overlays = {
    [STATES.MENU]: document.getElementById("screen-menu"),
    [STATES.LEVEL_SELECT]: document.getElementById("screen-levels"),
    [STATES.PAUSED]: document.getElementById("screen-pause"),
    [STATES.LEVEL_COMPLETE]: document.getElementById("screen-complete"),
    [STATES.GAME_OVER]: document.getElementById("screen-gameover"),
    [STATES.VICTORY]: document.getElementById("screen-victory")
  };

  const pauseLevelLabel = document.getElementById("pause-level-label");
  const completeTitle = document.getElementById("complete-title");
  const completeStats = document.getElementById("complete-stats");
  const gameoverTitle = document.getElementById("gameover-title");
  const gameoverReason = document.getElementById("gameover-reason");
  const gameoverStats = document.getElementById("gameover-stats");
  const victoryStats = document.getElementById("victory-stats");

  const badgeLvl1 = document.getElementById("badge-level-1");
  const badgeLvl2 = document.getElementById("badge-level-2");
  const badgeLvl3 = document.getElementById("badge-level-3");
  const bestScoreLvl1 = document.getElementById("best-score-1");
  const bestScoreLvl2 = document.getElementById("best-score-2");
  const bestScoreLvl3 = document.getElementById("best-score-3");
  const bestMedalLvl1 = document.getElementById("best-medal-1");
  const bestMedalLvl2 = document.getElementById("best-medal-2");
  const bestMedalLvl3 = document.getElementById("best-medal-3");
  const btnMute = document.getElementById("btn-mute");
  const soundVolume = document.getElementById("sound-volume");
  const soundVolumeValue = document.getElementById("sound-volume-value");
  const hapticsToggle = document.getElementById("haptics-toggle");
  const assistToggle = document.getElementById("assist-toggle");

  // Input state
  const keys = {
    left: false,
    right: false
  };
  let jumpBufferTimer = 0;
  let bubbleCooldown = 0;

  // Ambient clouds & background bubbles
  const clouds = Array.from({ length: 8 }, (_, i) => ({
    x: (i * 155) % CANVAS_W,
    y: 45 + ((i * 53) % 210),
    scale: 0.65 + (i % 4) * 0.2,
    speed: 10 + (i % 3) * 6
  }));

  const bgBubbles = Array.from({ length: 16 }, (_, i) => ({
    x: (i * 73) % CANVAS_W,
    y: (i * 41) % CANVAS_H,
    r: 5 + (i % 5) * 3.5,
    speed: 14 + (i % 4) * 8,
    wobble: i * 0.9
  }));

  const SAVE_KEY = "bubble-jumper-progress-v1";
  const HAPTICS_KEY = "bubble-jumper-haptics";
  const ASSIST_KEY = "bubble-jumper-assist-mode";
  const MEDAL_RANK = { bronze: 1, silver: 2, gold: 3 };
  const MEDAL_ICON = { bronze: "🥉", silver: "🥈", gold: "🥇" };

  function getRunMedal(gemsCollected, totalGems, lives) {
    const gemRatio = totalGems ? gemsCollected / totalGems : 0;
    if (gemRatio === 1 && lives >= 2) return "gold";
    if (gemRatio >= 0.6) return "silver";
    return "bronze";
  }

  function readAssistPreference() {
    try {
      return window.localStorage.getItem(ASSIST_KEY) === "true";
    } catch {
      return false;
    }
  }

  function readHapticsPreference() {
    try {
      return window.localStorage.getItem(HAPTICS_KEY) === "true";
    } catch {
      return false;
    }
  }

  function loadProgress() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(SAVE_KEY)) || {};
      return {
        completedLevels: Array.from(
          { length: window.LEVELS.length },
          (_, index) => saved.completedLevels?.[index] === true
        ),
        bestScores: Array.from(
          { length: window.LEVELS.length },
          (_, index) => Number.isSafeInteger(saved.bestScores?.[index]) && saved.bestScores[index] >= 0
            ? saved.bestScores[index]
            : 0
        ),
        bestMedals: Array.from(
          { length: window.LEVELS.length },
          (_, index) => Object.hasOwn(MEDAL_RANK, saved.bestMedals?.[index])
            ? saved.bestMedals[index]
            : null
        )
      };
    } catch {
      return {
        completedLevels: Array(window.LEVELS.length).fill(false),
        bestScores: Array(window.LEVELS.length).fill(0),
        bestMedals: Array(window.LEVELS.length).fill(null)
      };
    }
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({
        completedLevels: game.completedLevels,
        bestScores: game.bestScores,
        bestMedals: game.bestMedals
      }));
    } catch {}
  }

  const savedProgress = loadProgress();

  // Game runtime state
  const game = {
    state: STATES.MENU,
    reducedMotion: motionPreference.matches,
    hapticsEnabled: readHapticsPreference(),
    assistMode: readAssistPreference(),
    levelIndex: 0,
    totalScore: 0,
    levelScore: 0,
    completedLevels: savedProgress.completedLevels,
    bestScores: savedProgress.bestScores,
    bestMedals: savedProgress.bestMedals,
    timeRemaining: 90,
    lives: 3,
    maxLives: 3,
    bubblesRemaining: 10,
    maxBubbles: 10,
    levelDef: null,
    platforms: [],
    switches: [],
    checkpoints: [],
    respawnPoint: null,
    checkpointActive: false,
    hazards: [],
    gems: [],
    bubbles: [],
    particles: [],
    floatingTexts: [],
    outOfBubblesTimer: 0,
    elapsed: 0,
    player: null
  };

  function triggerHaptic(pattern) {
    if (!game.hapticsEnabled || typeof navigator.vibrate !== "function") return;
    try {
      navigator.vibrate(pattern);
    } catch {}
  }

  const updateMotionPreference = (event) => {
    game.reducedMotion = event.matches;
    if (game.reducedMotion) game.particles.length = 0;
  };
  if (motionPreference.addEventListener) {
    motionPreference.addEventListener("change", updateMotionPreference);
  } else {
    motionPreference.addListener(updateMotionPreference);
  }

  function createPlayer(spawn) {
    return {
      x: spawn.x,
      y: spawn.y,
      w: PLAYER_W,
      h: PLAYER_H,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      coyoteTimer: 0,
      standingPlatform: null,
      invulnTimer: 0,
      runAnim: 0,
      blinkTimer: 2.5,
      squashX: 1,
      squashY: 1
    };
  }

  function setState(newState) {
    game.state = newState;

    const announcements = {
      [STATES.MENU]: "Main menu",
      [STATES.LEVEL_SELECT]: "Level selection",
      [STATES.PLAYING]: `Playing ${game.levelDef.fullName}`,
      [STATES.PAUSED]: `Game paused. ${game.levelDef.fullName}`,
      [STATES.LEVEL_COMPLETE]: `${game.levelDef.name} complete`,
      [STATES.GAME_OVER]: `Game over. ${gameoverReason.textContent}`,
      [STATES.VICTORY]: "Victory. All levels completed"
    };
    gameAnnouncer.textContent = announcements[newState];

    Object.entries(overlays).forEach(([stateKey, el]) => {
      if (!el) return;
      el.classList.toggle("active", stateKey === newState);
    });

    const showHud = newState === STATES.PLAYING || newState === STATES.PAUSED;
    hud.classList.toggle("hidden", !showHud);
    gameFrame.classList.toggle("overlay-open", newState !== STATES.PLAYING);
    touchControls.classList.toggle("hidden", newState !== STATES.PLAYING);

    if (newState !== STATES.PLAYING) {
      keys.left = false;
      keys.right = false;
      clearTouchStates();
    }

    if (newState === STATES.LEVEL_SELECT) {
      updateLevelBadges();
    }
  }

  function updateLevelBadges() {
    if (game.completedLevels[0]) {
      badgeLvl1.textContent = "Cleared ✓";
      badgeLvl1.className = "level-badge cleared";
    } else {
      badgeLvl1.textContent = "Starter";
      badgeLvl1.className = "level-badge easy";
    }

    if (game.completedLevels[1]) {
      badgeLvl2.textContent = "Cleared ✓";
      badgeLvl2.className = "level-badge cleared";
    } else {
      badgeLvl2.textContent = "Challenge";
      badgeLvl2.className = "level-badge hard";
    }

    if (game.completedLevels[2]) {
      badgeLvl3.textContent = "Cleared ✓";
      badgeLvl3.className = "level-badge cleared";
    } else {
      badgeLvl3.textContent = "Advanced";
      badgeLvl3.className = "level-badge hard";
    }

    bestScoreLvl1.textContent = game.bestScores[0] ? String(game.bestScores[0]) : "—";
    bestScoreLvl2.textContent = game.bestScores[1] ? String(game.bestScores[1]) : "—";
    bestScoreLvl3.textContent = game.bestScores[2] ? String(game.bestScores[2]) : "—";
    bestMedalLvl1.textContent = game.bestMedals[0] ? MEDAL_ICON[game.bestMedals[0]] : "";
    bestMedalLvl2.textContent = game.bestMedals[1] ? MEDAL_ICON[game.bestMedals[1]] : "";
    bestMedalLvl3.textContent = game.bestMedals[2] ? MEDAL_ICON[game.bestMedals[2]] : "";
  }

  function loadLevel(index, preserveTotalScore = false) {
    const def = window.LEVELS[index];
    game.levelIndex = index;
    game.levelDef = def;
    if (!preserveTotalScore) {
      game.totalScore = index === 0 ? 0 : game.totalScore;
    }
    game.levelScore = 0;
    game.timeRemaining = def.timeLimit;
    game.maxLives = def.lives + (game.assistMode ? 1 : 0);
    game.lives = game.maxLives;
    game.maxBubbles = def.maxBubbles + (game.assistMode ? 2 : 0);
    game.bubblesRemaining = game.maxBubbles;
    game.outOfBubblesTimer = 0;

    game.platforms = def.platforms.map((p) => ({
      ...p,
      dir: 1,
      dx: 0,
      dy: 0,
      active: p.type !== "switchPlatform"
    }));

    game.switches = def.switches.map((s) => ({
      ...s,
      activated: false
    }));

    game.checkpoints = (def.checkpoints || []).map((checkpoint) => ({
      ...checkpoint,
      spawn: { ...checkpoint.spawn },
      activated: false
    }));
    game.respawnPoint = { ...def.spawn };
    game.checkpointActive = false;

    game.hazards = def.hazards.map((h) => ({
      ...h,
      dir: 1,
      angle: 0
    }));

    game.gems = def.gems.map((g, i) => ({
      x: g.x,
      y: g.y,
      r: 12,
      collected: false,
      bobOffset: i * 0.8
    }));

    game.bubbles = [];
    game.particles = [];
    game.floatingTexts = [];
    game.player = createPlayer(def.spawn);
    jumpBufferTimer = 0;
    bubbleCooldown = 0;

    updateSwitchStates();
    syncHUD();
  }

  function startLevel(index, resetTotal = false) {
    if (resetTotal) game.totalScore = 0;
    loadLevel(index, !resetTotal);
    setState(STATES.PLAYING);
  }

  function restartCurrentLevel() {
    loadLevel(game.levelIndex, true);
    setState(STATES.PLAYING);
  }

  function syncHUD() {
    if (!game.levelDef) return;
    hudLevel.textContent = game.levelDef.fullName;

    // Hearts
    hudHearts.innerHTML = "";
    for (let i = 0; i < game.maxLives; i++) {
      const span = document.createElement("span");
      span.className = "heart-icon" + (i >= game.lives ? " lost" : "");
      span.textContent = "❤️";
      hudHearts.appendChild(span);
    }

    // Bubbles
    hudBubblesIcons.innerHTML = "";
    for (let i = 0; i < game.maxBubbles; i++) {
      const dot = document.createElement("span");
      dot.className = "bubble-dot" + (i >= game.bubblesRemaining ? " used" : "");
      hudBubblesIcons.appendChild(dot);
    }
    hudBubblesText.textContent = `${game.bubblesRemaining}/${game.maxBubbles}`;
    bubblesPill.classList.toggle("empty", game.bubblesRemaining === 0);

    // Timer
    const secs = Math.max(0, Math.ceil(game.timeRemaining));
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    hudTimer.textContent = `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    hudTimerPill.classList.toggle("warning", secs <= 15);

    // Score
    hudScore.textContent = String(game.totalScore + game.levelScore);
  }

  // ==================== COLLISION HELPERS ====================
  function rectOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function circleRectOverlap(cx, cy, r, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  function getActiveSolids() {
    const solids = [];
    for (const p of game.platforms) {
      if (p.active) solids.push(p);
    }
    for (const b of game.bubbles) {
      solids.push(b);
    }
    return solids;
  }

  function updateSwitchStates() {
    const switchMap = new Map();
    for (const sw of game.switches) {
      switchMap.set(sw.id, sw.activated);
    }
    for (const p of game.platforms) {
      if (p.type === "switchPlatform") {
        const swState = Boolean(switchMap.get(p.switchId));
        p.active = swState === Boolean(p.activeWhen);
      }
    }
  }

  // ==================== PARTICLES & FLOATING TEXT ====================
  function spawnParticles(x, y, color, count = 12, speed = 130, radius = 4) {
    if (game.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.75);
      game.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        r: radius * (0.65 + Math.random() * 0.7),
        color,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        ring: false
      });
    }
  }

  function spawnBubblePopEffect(b) {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const colors = ["#ffffff", "#a5f3fc", "#38bdf8", "#f472b6", "#c4b5fd"];
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
      const spd = 75 + Math.random() * 115;
      game.particles.push({
        x: cx + (Math.random() - 0.5) * b.w * 0.5,
        y: cy + (Math.random() - 0.5) * b.h * 0.4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        r: 2.5 + Math.random() * 3.5,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 0.38 + Math.random() * 0.25,
        ring: i % 3 === 0
      });
    }
  }

  function addFloatingText(x, y, text, color = "#ffffff") {
    game.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 1.05
    });
  }

  // ==================== BUBBLE CREATION ====================
  function tryCreateBubble() {
    if (game.state !== STATES.PLAYING) return;
    if (bubbleCooldown > 0) return;
    if (game.bubblesRemaining <= 0) {
      addFloatingText(
        game.player.x + game.player.w / 2,
        game.player.y - 12,
        "No Bubbles Left!",
        "#fda4af"
      );
      window.soundFX.bubblePop();
      bubbleCooldown = BUBBLE_COOLDOWN;
      return;
    }

    const p = game.player;
    const solids = getActiveSolids();
    const playerCx = p.x + p.w / 2;

    // Candidate positions:
    // If airborne, prefer right beneath feet so player can chain mid-air jumps effortlessly;
    // If grounded, prefer slightly ahead in facing direction as a stepping stone.
    const candidates = [];
    if (!p.onGround) {
      candidates.push({
        x: playerCx - BUBBLE_W / 2,
        y: p.y + p.h + 4
      });
      candidates.push({
        x: playerCx + p.facing * 64 - BUBBLE_W / 2,
        y: p.y + p.h - 14
      });
    } else {
      candidates.push({
        x: playerCx + p.facing * 72 - BUBBLE_W / 2,
        y: p.y + p.h - 32
      });
      candidates.push({
        x: playerCx + p.facing * 52 - BUBBLE_W / 2,
        y: p.y - 18
      });
    }

    let chosen = null;
    for (const cand of candidates) {
      const clampedX = Math.max(12, Math.min(CANVAS_W - BUBBLE_W - 12, cand.x));
      const clampedY = Math.max(24, Math.min(CANVAS_H - BUBBLE_H - 12, cand.y));
      const box = { x: clampedX, y: clampedY, w: BUBBLE_W, h: BUBBLE_H };

      const overlapsPlayer = rectOverlap(box, p);
      const overlapsSolid = solids.some((s) => rectOverlap(box, s));
      if (!overlapsPlayer && !overlapsSolid) {
        chosen = box;
        break;
      }
    }

    // Fallback: place cleanly out of player's AABB even if near a wall
    if (!chosen) {
      const fallbackX = Math.max(
        12,
        Math.min(CANVAS_W - BUBBLE_W - 12, playerCx + p.facing * 56 - BUBBLE_W / 2)
      );
      let fallbackY = Math.max(
        24,
        Math.min(CANVAS_H - BUBBLE_H - 12, p.onGround ? p.y - BUBBLE_H - 8 : p.y + p.h + 4)
      );
      const box = { x: fallbackX, y: fallbackY, w: BUBBLE_W, h: BUBBLE_H };
      if (rectOverlap(box, p)) {
        fallbackY = Math.min(CANVAS_H - BUBBLE_H - 12, p.y + p.h + 4);
      }
      chosen = { x: fallbackX, y: fallbackY, w: BUBBLE_W, h: BUBBLE_H };
    }

    game.bubbles.push({
      x: chosen.x,
      y: chosen.y,
      baseY: chosen.y,
      w: BUBBLE_W,
      h: BUBBLE_H,
      age: 0,
      maxAge: game.levelDef.bubbleDuration,
      bobPhase: Math.random() * Math.PI * 2,
      dx: 0,
      dy: 0
    });

    game.bubblesRemaining -= 1;
    bubbleCooldown = BUBBLE_COOLDOWN;
    window.soundFX.bubbleCreate();
    triggerHaptic(12);
    spawnParticles(
      chosen.x + BUBBLE_W / 2,
      chosen.y + BUBBLE_H / 2,
      "#67e8f9",
      10,
      90,
      3.5
    );
    syncHUD();
  }

  // ==================== DAMAGE, WIN & LOSE ====================
  function triggerGameOver(reasonText) {
    window.soundFX.gameOver();
    gameoverTitle.textContent =
      game.timeRemaining <= 0 ? "Time's Up!" : "Out of Lives!";
    gameoverReason.textContent = reasonText;

    const currentScore = game.totalScore + game.levelScore;
    gameoverStats.innerHTML = `
      <div class="stat-row">
        <span class="stat-label">Level</span>
        <span class="stat-value">${game.levelDef.fullName}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Score Reached</span>
        <span class="stat-value">${currentScore}</span>
      </div>
    `;
    setState(STATES.GAME_OVER);
  }

  function takeDamage(fellOut, reason) {
    const p = game.player;
    if (!fellOut && p.invulnTimer > 0) return;

    game.lives -= 1;
    window.soundFX.hurt();
    triggerHaptic([45, 25, 45]);
    spawnParticles(p.x + p.w / 2, p.y + p.h / 2, "#fb7185", 16, 160, 4);
    syncHUD();

    if (game.lives <= 0) {
      triggerGameOver(reason);
      return;
    }

    if (fellOut) {
      // Respawn safely at start platform
      p.x = game.respawnPoint.x;
      p.y = game.respawnPoint.y;
      p.vx = 0;
      p.vy = 0;
      p.standingPlatform = null;
      p.invulnTimer = 1.4;
      gameAnnouncer.textContent = game.checkpointActive ? "Returned to checkpoint" : "Returned to start";
      addFloatingText(p.x + p.w / 2, p.y - 10, "-1 Life", "#fda4af");
    } else {
      p.invulnTimer = 1.4;
      p.vy = -340;
      p.vx = -p.facing * 180;
      addFloatingText(p.x + p.w / 2, p.y - 10, "Ouch!", "#fda4af");
    }
  }

  function completeLevel() {
    window.soundFX.win();
    game.completedLevels[game.levelIndex] = true;

    const timeBonus = Math.round(game.timeRemaining * 10);
    const bubbleBonus = game.bubblesRemaining * 50;
    const clearBonus = 300;
    const stageTotal = game.levelScore + clearBonus + timeBonus + bubbleBonus;
    game.totalScore += stageTotal;
    const gemsCollected = game.gems.filter((gem) => gem.collected).length;
    const medal = getRunMedal(gemsCollected, game.gems.length, game.lives);
    game.bestScores[game.levelIndex] = Math.max(game.bestScores[game.levelIndex], stageTotal);
    if (!game.bestMedals[game.levelIndex] || MEDAL_RANK[medal] > MEDAL_RANK[game.bestMedals[game.levelIndex]]) {
      game.bestMedals[game.levelIndex] = medal;
    }
    saveProgress();

    const statsHTML = `
      <div class="stat-row">
        <span class="stat-label">Stage Clear Bonus</span>
        <span class="stat-value">+${clearBonus}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Time Bonus</span>
        <span class="stat-value">+${timeBonus}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Bubble Bonus (${game.bubblesRemaining} left)</span>
        <span class="stat-value">+${bubbleBonus}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Gems Collected</span>
        <span class="stat-value">${gemsCollected}/${game.gems.length}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Run Medal</span>
        <span class="stat-value medal-value ${medal}">${MEDAL_ICON[medal]} ${medal.toUpperCase()}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Total Score</span>
        <span class="stat-value">${game.totalScore}</span>
      </div>
    `;

    if (game.levelIndex < window.LEVELS.length - 1) {
      const nextLevel = window.LEVELS[game.levelIndex + 1];
      completeTitle.textContent = `${game.levelDef.name} Cleared!`;
      document.getElementById("btn-next-level").textContent = `Proceed to Level ${nextLevel.id} →`;
      completeStats.innerHTML = statsHTML;
      setState(STATES.LEVEL_COMPLETE);
    } else {
      victoryStats.innerHTML = statsHTML;
      setState(STATES.VICTORY);
    }
  }

  // ==================== UPDATE LOOP ====================
  function updateGameplay(dt) {
    const p = game.player;

    // Timer
    const prevSec = Math.ceil(game.timeRemaining);
    game.timeRemaining -= dt;
    const currSec = Math.ceil(game.timeRemaining);
    if (currSec !== prevSec) {
      syncHUD();
    }
    if (game.timeRemaining <= 0) {
      game.timeRemaining = 0;
      syncHUD();
      triggerGameOver("The countdown timer reached zero!");
      return;
    }

    if (bubbleCooldown > 0) bubbleCooldown -= dt;
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (jumpBufferTimer > 0) jumpBufferTimer -= dt;

    if (game.bubblesRemaining === 0 && game.bubbles.length === 0) {
      game.outOfBubblesTimer += dt;
    } else {
      game.outOfBubblesTimer = 0;
    }

    // 1. Update Moving Platforms
    const switchMap = new Map(game.switches.map((s) => [s.id, s.activated]));
    for (const plat of game.platforms) {
      plat.dx = 0;
      plat.dy = 0;
      if (plat.type !== "moving") continue;
      if (plat.switchId && !switchMap.get(plat.switchId)) continue;

      const delta = plat.speed * plat.dir * dt;
      if (plat.axis === "x") {
        const oldX = plat.x;
        plat.x += delta;
        if (plat.x >= plat.max) {
          plat.x = plat.max;
          plat.dir = -1;
        } else if (plat.x <= plat.min) {
          plat.x = plat.min;
          plat.dir = 1;
        }
        plat.dx = plat.x - oldX;
      } else {
        const oldY = plat.y;
        plat.y += delta;
        if (plat.y >= plat.max) {
          plat.y = plat.max;
          plat.dir = -1;
        } else if (plat.y <= plat.min) {
          plat.y = plat.min;
          plat.dir = 1;
        }
        plat.dy = plat.y - oldY;
      }
    }

    // 2. Update Temporary Bubble Platforms (bobbing + lifetime)
    for (let i = game.bubbles.length - 1; i >= 0; i--) {
      const b = game.bubbles[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        if (p.standingPlatform === b) {
          p.standingPlatform = null;
          p.onGround = false;
        }
        spawnBubblePopEffect(b);
        window.soundFX.bubblePop();
        game.bubbles.splice(i, 1);
        continue;
      }
      const oldY = b.y;
      b.y = b.baseY + Math.sin(b.age * 3.4 + b.bobPhase) * 3.5;
      b.dy = b.y - oldY;
    }

    // 3. Carry player if standing on a moving platform or bobbing bubble
    if (p.onGround && p.standingPlatform) {
      p.x += p.standingPlatform.dx || 0;
      p.y += p.standingPlatform.dy || 0;
    }

    // 4. Horizontal Movement
    const moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (moveDir !== 0) p.facing = moveDir;

    const targetVx = moveDir * MOVE_SPEED;
    const accel = p.onGround ? GROUND_ACCEL : AIR_ACCEL;
    if (p.vx < targetVx) {
      p.vx = Math.min(targetVx, p.vx + accel * dt);
    } else if (p.vx > targetVx) {
      p.vx = Math.max(targetVx, p.vx - accel * dt);
    }

    // 5. Coyote Time & Jump Buffer
    if (p.onGround) {
      p.coyoteTimer = COYOTE_TIME;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = JUMP_VY;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.standingPlatform = null;
      jumpBufferTimer = 0;
      p.squashX = 0.8;
      p.squashY = 1.24;
      window.soundFX.jump();
      triggerHaptic(10);
      spawnParticles(p.x + p.w / 2, p.y + p.h, "#e0f2fe", 6, 85, 3);
    }

    // 6. Apply Gravity
    p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * dt);

    const solids = getActiveSolids();

    // 7. Integrate X & Resolve X Collisions (prevents walking through walls/gates)
    p.x += p.vx * dt;
    if (p.x < 0) {
      p.x = 0;
      p.vx = 0;
    } else if (p.x + p.w > CANVAS_W) {
      p.x = CANVAS_W - p.w;
      p.vx = 0;
    }

    for (const s of solids) {
      if (rectOverlap(p, s)) {
        if (p.vx > 0) {
          p.x = s.x - p.w;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = s.x + s.w;
          p.vx = 0;
        } else {
          // Moving platform pushed horizontally into stationary player
          const overlapLeft = p.x + p.w - s.x;
          const overlapRight = s.x + s.w - p.x;
          if (overlapLeft < overlapRight) {
            p.x = s.x - p.w;
          } else {
            p.x = s.x + s.w;
          }
        }
      }
    }

    // 8. Integrate Y & Resolve Y Collisions (prevents jumping through solid platforms)
    const wasOnGround = p.onGround;
    p.y += p.vy * dt;
    p.onGround = false;
    p.standingPlatform = null;

    if (p.y < 0) {
      p.y = 0;
      if (p.vy < 0) p.vy = 0;
    }

    for (const s of solids) {
      if (rectOverlap(p, s)) {
        if (p.vy >= 0) {
          p.y = s.y - p.h;
          if (!wasOnGround && p.vy > 180) {
            p.squashX = 1.22;
            p.squashY = 0.8;
          }
          p.vy = 0;
          p.onGround = true;
          p.standingPlatform = s;
        } else {
          // Head bump: blocks jumping upward through solid platforms!
          p.y = s.y + s.h;
          p.vy = 0;
        }
      }
    }

    // Smoothly relax squash-and-stretch and animate running/blinking
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);
    if (p.onGround && Math.abs(p.vx) > 25) {
      p.runAnim += dt * 13;
    } else {
      p.runAnim = 0;
    }
    p.blinkTimer -= dt;
    if (p.blinkTimer <= -0.12) {
      p.blinkTimer = 2.4 + Math.random() * 2.5;
    }

    // 9. Fall off bottom of stage -> Dangerous Gap Hazard
    if (p.y > CANVAS_H + 28) {
      takeDamage(true, "You fell into the clouds below!");
      return;
    }

    // 10. Switches
    for (const sw of game.switches) {
      if (!sw.activated && rectOverlap(p, sw)) {
        sw.activated = true;
        updateSwitchStates();
        game.levelScore += 150;
        window.soundFX.switchActivate();
        triggerHaptic(20);
        spawnParticles(sw.x + sw.w / 2, sw.y, sw.color, 18, 160, 4);
        addFloatingText(sw.x + sw.w / 2, sw.y - 16, "+150 SWITCH ON!", sw.color);
        syncHUD();
      }
    }

    for (const checkpoint of game.checkpoints) {
      if (!checkpoint.activated && rectOverlap(p, checkpoint)) {
        checkpoint.activated = true;
        game.checkpointActive = true;
        game.respawnPoint = { ...checkpoint.spawn };
        gameAnnouncer.textContent = "Checkpoint reached";
        addFloatingText(checkpoint.x, checkpoint.y - 8, "CHECKPOINT!", "#a7f3d0");
      }
    }

    // 11. Collectible Star Gems
    for (const gem of game.gems) {
      if (gem.collected) continue;
      const bobY = gem.y + Math.sin(game.elapsed * 3.5 + gem.bobOffset) * 5;
      if (circleRectOverlap(gem.x, bobY, gem.r + 3, p)) {
        gem.collected = true;
        game.levelScore += 100;
        window.soundFX.gem();
        triggerHaptic(14);
        spawnParticles(gem.x, bobY, "#fde047", 14, 130, 3.5);
        addFloatingText(gem.x, bobY - 12, "+100", "#fef08a");
        syncHUD();
      }
    }

    // 12. Moving Obstacles / Spike Drones
    for (const h of game.hazards) {
      const delta = h.speed * h.dir * dt;
      if (h.axis === "x") {
        h.x += delta;
        if (h.x >= h.max) {
          h.x = h.max;
          h.dir = -1;
        } else if (h.x <= h.min) {
          h.x = h.min;
          h.dir = 1;
        }
      } else {
        h.y += delta;
        if (h.y >= h.max) {
          h.y = h.max;
          h.dir = -1;
        } else if (h.y <= h.min) {
          h.y = h.min;
          h.dir = 1;
        }
      }
      h.angle += dt * 3.2;

      if (circleRectOverlap(h.x, h.y, h.r - 2, p)) {
        takeDamage(false, "Hit by a Sky Spike Drone!");
        if (game.state !== STATES.PLAYING) return;
      }
    }

    // 13. Check Exit Portal
    if (rectOverlap(p, game.levelDef.exit)) {
      completeLevel();
    }
  }

  function updateAmbient(dt) {
    game.elapsed += dt;

    if (!game.reducedMotion) {
      for (const c of clouds) {
        c.x += c.speed * dt;
        if (c.x > CANVAS_W + 120) c.x = -120;
      }

      for (const b of bgBubbles) {
        b.y -= b.speed * dt;
        b.x += Math.sin(game.elapsed * 1.4 + b.wobble) * 12 * dt;
        if (b.y < -20) {
          b.y = CANVAS_H + 20;
          b.x = Math.random() * CANVAS_W;
        }
      }
    }

    for (let i = game.particles.length - 1; i >= 0; i--) {
      const pt = game.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        game.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
    }

    for (let i = game.floatingTexts.length - 1; i >= 0; i--) {
      const ft = game.floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        game.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 32 * dt;
    }
  }

  // ==================== RENDERING ====================
  function drawRoundedRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawBackground(theme) {
    const isSunset = theme === "sunset";

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    if (isSunset) {
      skyGrad.addColorStop(0, "#1e1b4b");
      skyGrad.addColorStop(0.42, "#7c3aed");
      skyGrad.addColorStop(0.78, "#f97316");
      skyGrad.addColorStop(1, "#fde047");
    } else {
      skyGrad.addColorStop(0, "#0284c7");
      skyGrad.addColorStop(0.48, "#38bdf8");
      skyGrad.addColorStop(1, "#bae6fd");
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Sun / Twilight Moon Glow
    const sunX = isSunset ? 830 : 870;
    const sunY = isSunset ? 150 : 95;
    const glow = ctx.createRadialGradient(sunX, sunY, 15, sunX, sunY, 115);
    glow.addColorStop(0, isSunset ? "rgba(254, 240, 138, 0.95)" : "rgba(255, 255, 230, 0.95)");
    glow.addColorStop(0.4, isSunset ? "rgba(251, 146, 60, 0.4)" : "rgba(254, 249, 195, 0.4)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 115, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isSunset ? "#fde68a" : "#fef9c3";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();

    // Distant Floating Islands (parallax-like background silhouettes)
    const distantIslands = [
      { x: 140, y: 340, w: 120, h: 48 },
      { x: 460, y: 270, w: 95, h: 38 },
      { x: 760, y: 365, w: 130, h: 52 }
    ];
    for (const di of distantIslands) {
      ctx.save();
      ctx.globalAlpha = isSunset ? 0.36 : 0.42;
      ctx.fillStyle = isSunset ? "#4c1d95" : "#0369a1";
      ctx.beginPath();
      ctx.moveTo(di.x, di.y);
      ctx.lineTo(di.x + di.w, di.y);
      ctx.lineTo(di.x + di.w * 0.72, di.y + di.h);
      ctx.lineTo(di.x + di.w * 0.25, di.y + di.h * 0.85);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isSunset ? "#a855f7" : "#34d399";
      drawRoundedRect(di.x - 4, di.y - 7, di.w + 8, 12, 6);
      ctx.fill();
      ctx.restore();
    }

    // Fluffy Clouds
    for (const c of clouds) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.fillStyle = isSunset ? "rgba(254, 215, 170, 0.55)" : "rgba(255, 255, 255, 0.78)";
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.arc(24, -8, 30, 0, Math.PI * 2);
      ctx.arc(54, -2, 24, 0, Math.PI * 2);
      ctx.arc(26, 10, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ambient decorative background bubbles
    for (const b of bgBubbles) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Bottom cloud mist warning strip (dangerous abyss)
    const mistGrad = ctx.createLinearGradient(0, CANVAS_H - 46, 0, CANVAS_H);
    mistGrad.addColorStop(0, "rgba(255,255,255,0)");
    mistGrad.addColorStop(1, isSunset ? "rgba(251, 113, 133, 0.35)" : "rgba(255, 255, 255, 0.55)");
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, CANVAS_H - 46, CANVAS_W, 46);
  }

  function drawPlatforms(theme) {
    const isSunset = theme === "sunset";

    // Draw subtle energy link lines from switches to controlled platforms
    for (const sw of game.switches) {
      for (const p of game.platforms) {
        if (p.switchId === sw.id) {
          ctx.save();
          ctx.setLineDash([6, 6]);
          ctx.lineDashOffset = -game.elapsed * 24;
          ctx.strokeStyle = sw.activated ? sw.color : "rgba(255,255,255,0.28)";
          ctx.lineWidth = sw.activated ? 2.5 : 1.5;
          ctx.beginPath();
          ctx.moveTo(sw.x + sw.w / 2, sw.y + sw.h / 2);
          ctx.lineTo(p.x + p.w / 2, p.y + p.h / 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    for (const p of game.platforms) {
      if (p.type === "static") {
        // Earthy / stone underside
        const bodyGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        if (isSunset) {
          bodyGrad.addColorStop(0, "#7c2d12");
          bodyGrad.addColorStop(1, "#431407");
        } else {
          bodyGrad.addColorStop(0, "#b45309");
          bodyGrad.addColorStop(1, "#78350f");
        }
        ctx.fillStyle = bodyGrad;
        drawRoundedRect(p.x + 2, p.y + 6, p.w - 4, p.h - 6, 9);
        ctx.fill();

        // Grass / moss top cap
        const topGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + 12);
        if (isSunset) {
          topGrad.addColorStop(0, "#f59e0b");
          topGrad.addColorStop(1, "#d97706");
        } else {
          topGrad.addColorStop(0, "#4ade80");
          topGrad.addColorStop(1, "#16a34a");
        }
        ctx.fillStyle = topGrad;
        drawRoundedRect(p.x, p.y, p.w, 12, 6);
        ctx.fill();

        // Specular outline
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 1.5;
        drawRoundedRect(p.x, p.y, p.w, p.h, 8);
        ctx.stroke();
      } else if (p.type === "moving") {
        const powered = !p.switchId || game.switches.some((s) => s.id === p.switchId && s.activated);
        ctx.save();
        if (!powered) ctx.globalAlpha = 0.55;

        const mGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        mGrad.addColorStop(0, "#38bdf8");
        mGrad.addColorStop(1, "#1d4ed8");
        ctx.fillStyle = mGrad;
        drawRoundedRect(p.x, p.y, p.w, p.h, 10);
        ctx.fill();

        ctx.strokeStyle = powered ? "#e0f2fe" : "#94a3b8";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Chevron indicators
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const arrow = p.axis === "x" ? "◀  ▶" : "▲  ▼";
        ctx.fillText(powered ? arrow : "LOCKED", p.x + p.w / 2, p.y + p.h / 2 + 1);
        ctx.restore();
      } else if (p.type === "switchPlatform") {
        if (p.active) {
          ctx.save();
          ctx.fillStyle = p.isGate ? "rgba(245, 158, 11, 0.85)" : p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 14;
          drawRoundedRect(p.x, p.y, p.w, p.h, 8);
          ctx.fill();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();

          if (p.isGate) {
            ctx.fillStyle = "#fffbeb";
            ctx.font = "bold 13px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("🔒", p.x + p.w / 2, p.y + p.h / 2 + 5);
          }
          ctx.restore();
        } else if (!p.isGate) {
          // Blueprint dashed outline for inactive energy bridge
          ctx.save();
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 2;
          drawRoundedRect(p.x, p.y, p.w, p.h, 8);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  function drawSwitches() {
    for (const sw of game.switches) {
      ctx.save();
      // Base pedestal
      ctx.fillStyle = "#1e293b";
      drawRoundedRect(sw.x - 4, sw.y + sw.h - 6, sw.w + 8, 6, 3);
      ctx.fill();

      // Glowing button pad (depresses when activated)
      const padH = sw.activated ? 6 : 12;
      const padY = sw.y + sw.h - 6 - padH;
      ctx.fillStyle = sw.color;
      if (sw.activated) {
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 14;
      }
      drawRoundedRect(sw.x, padY, sw.w, padH, 5);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Label above switch
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(sw.activated ? "ACTIVE ✓" : sw.label, sw.x + sw.w / 2, sw.y - 8);
      ctx.restore();
    }
  }

  function drawCheckpoints() {
    for (const checkpoint of game.checkpoints) {
      const color = checkpoint.activated ? "#34d399" : "#e2e8f0";
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(checkpoint.x + 4, checkpoint.y + checkpoint.h);
      ctx.lineTo(checkpoint.x + 4, checkpoint.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(checkpoint.x + 5, checkpoint.y + 1);
      ctx.lineTo(checkpoint.x + checkpoint.w, checkpoint.y + 7);
      ctx.lineTo(checkpoint.x + 5, checkpoint.y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawGhostHints() {
    for (const gh of game.levelDef.ghostHints) {
      ctx.save();
      const pulse = 0.45 + Math.sin(game.elapsed * 4) * 0.2;
      ctx.globalAlpha = pulse;
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(gh.x + gh.w / 2, gh.y + gh.h / 2, gh.w / 2, gh.h / 2 + 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fill();

      ctx.globalAlpha = 0.92;
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fef08a";
      ctx.fillText(gh.label, gh.x + gh.w / 2, gh.y - 10);
      ctx.restore();
    }
  }

  function drawTutorialSigns() {
    for (const s of game.levelDef.signs) {
      ctx.save();
      ctx.font = "bold 12.5px sans-serif";
      const textW = ctx.measureText(s.text).width;
      const boxW = textW + 22;
      const boxH = 26;
      const bx = s.x - boxW / 2;
      const by = s.y - boxH / 2;

      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.strokeStyle = "rgba(186, 230, 253, 0.6)";
      ctx.lineWidth = 1.5;
      drawRoundedRect(bx, by, boxW, boxH, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(s.text, s.x, s.y + 0.5);
      ctx.restore();
    }
  }

  function drawGems() {
    for (const g of game.gems) {
      if (g.collected) continue;
      const y = g.y + Math.sin(game.elapsed * 3.5 + g.bobOffset) * 5;
      ctx.save();
      ctx.translate(g.x, y);
      ctx.rotate(Math.sin(game.elapsed * 2.5 + g.bobOffset) * 0.14);

      ctx.shadowColor = "#facc15";
      ctx.shadowBlur = 12;

      // Diamond star gem
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 13);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#ca8a04";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 13);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHazards() {
    for (const h of game.hazards) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.angle);

      // Spikes
      ctx.fillStyle = "#ef4444";
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * i) / spikes);
        ctx.beginPath();
        ctx.moveTo(-4, -h.r + 3);
        ctx.lineTo(0, -h.r - 6);
        ctx.lineTo(4, -h.r + 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Drone core
      const coreGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, h.r);
      coreGrad.addColorStop(0, "#475569");
      coreGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, h.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#fca5a5";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Angry glowing eye
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawExitDoor() {
    const ex = game.levelDef.exit;
    const cx = ex.x + ex.w / 2;
    const cy = ex.y + ex.h / 2;

    const locked =
      game.levelDef.id === 2 &&
      !game.switches.some((s) => s.id === "sw_gold" && s.activated);

    ctx.save();
    // Wooden/stone arch frame
    ctx.fillStyle = locked ? "#475569" : "#1e293b";
    ctx.beginPath();
    ctx.moveTo(ex.x, ex.y + ex.h);
    ctx.lineTo(ex.x, ex.y + 22);
    ctx.arc(cx, ex.y + 22, ex.w / 2, Math.PI, 0, false);
    ctx.lineTo(ex.x + ex.w, ex.y + ex.h);
    ctx.closePath();
    ctx.fill();

    // Inner swirling portal
    const portalGrad = ctx.createRadialGradient(cx, cy + 4, 4, cx, cy + 4, 34);
    if (locked) {
      portalGrad.addColorStop(0, "#94a3b8");
      portalGrad.addColorStop(1, "#334155");
    } else {
      portalGrad.addColorStop(0, "#ffffff");
      portalGrad.addColorStop(0.4, "#34d399");
      portalGrad.addColorStop(1, "#059669");
    }
    ctx.fillStyle = portalGrad;
    ctx.beginPath();
    ctx.moveTo(ex.x + 6, ex.y + ex.h);
    ctx.lineTo(ex.x + 6, ex.y + 24);
    ctx.arc(cx, ex.y + 24, ex.w / 2 - 6, Math.PI, 0, false);
    ctx.lineTo(ex.x + ex.w - 6, ex.y + ex.h);
    ctx.closePath();
    ctx.fill();

    // Swirl rings when unlocked
    if (!locked) {
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 2;
      const pulseR = 6 + ((game.elapsed * 18) % 14);
      ctx.beginPath();
      ctx.arc(cx, cy + 6, pulseR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Label
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = locked ? "#fda4af" : "#ecfdf5";
    ctx.fillText(locked ? "LOCKED" : "EXIT", cx, ex.y - 8);
    ctx.restore();
  }

  function drawBubbles() {
    for (const b of game.bubbles) {
      const remaining = Math.max(0, 1 - b.age / b.maxAge);
      const popIn = Math.min(1, b.age / 0.14);
      const isExpiring = b.maxAge - b.age < 1.25;
      const wobble = isExpiring ? Math.sin(game.elapsed * 32) * 2.2 : 0;

      const cx = b.x + b.w / 2 + wobble;
      const cy = b.y + b.h / 2;
      const rx = (b.w / 2) * (0.4 + 0.6 * popIn);
      const ry = (b.h / 2 + 4) * (0.4 + 0.6 * popIn);

      ctx.save();
      if (isExpiring) {
        ctx.globalAlpha = 0.55 + Math.abs(Math.sin(game.elapsed * 12)) * 0.45;
      }

      // Iridescent soap bubble gradient
      const bGrad = ctx.createRadialGradient(
        cx - rx * 0.3,
        cy - ry * 0.35,
        2,
        cx,
        cy,
        rx
      );
      bGrad.addColorStop(0, "rgba(255, 255, 255, 0.88)");
      bGrad.addColorStop(0.45, "rgba(103, 232, 249, 0.48)");
      bGrad.addColorStop(0.85, "rgba(56, 189, 248, 0.62)");
      bGrad.addColorStop(1, "rgba(244, 114, 182, 0.72)");

      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rim highlight
      ctx.strokeStyle = isExpiring ? "#fde047" : "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glossy reflection dot
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.42, cy - ry * 0.36, 7, 3.2, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Lifetime progress bar inside/under bubble
      const barW = b.w - 20;
      const barX = cx - barW / 2;
      const barY = b.y + b.h + 5;
      ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
      drawRoundedRect(barX, barY, barW, 4, 2);
      ctx.fill();
      ctx.fillStyle = remaining > 0.35 ? "#67e8f9" : "#fb7185";
      drawRoundedRect(barX, barY, barW * remaining, 4, 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawPlayer() {
    const p = game.player;
    if (!p) return;

    // Blink during post-damage invulnerability
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0) {
      return;
    }

    const cx = p.x + p.w / 2;
    const bottomY = p.y + p.h;

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(p.squashX, p.squashY);

    // Flowing scarf behind player
    const scarfWave = Math.sin(game.elapsed * 10) * 3;
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(-p.facing * 4, -18);
    ctx.quadraticCurveTo(
      -p.facing * 16,
      -19 + scarfWave,
      -p.facing * 20,
      -12 + scarfWave
    );
    ctx.lineTo(-p.facing * 6, -12);
    ctx.closePath();
    ctx.fill();

    // Animated feet
    const stride = p.onGround ? Math.sin(p.runAnim) * 5 : 4;
    ctx.fillStyle = "#1e293b";
    drawRoundedRect(-10 + stride, -7, 8, 7, 3);
    ctx.fill();
    drawRoundedRect(2 - stride, -7, 8, 7, 3);
    ctx.fill();

    // Rounded jumper body
    const bodyGrad = ctx.createLinearGradient(0, -34, 0, -5);
    bodyGrad.addColorStop(0, "#38bdf8");
    bodyGrad.addColorStop(1, "#2563eb");
    ctx.fillStyle = bodyGrad;
    drawRoundedRect(-13, -33, 26, 27, 11);
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cute bubble-visor face
    ctx.fillStyle = "#fef3c7";
    drawRoundedRect(-9 + p.facing * 2, -29, 18, 13, 6);
    ctx.fill();

    // Eyes (blink periodically)
    const isBlinking = p.blinkTimer < 0;
    ctx.fillStyle = "#0f172a";
    const eyeOffsetX = p.facing * 3;
    if (isBlinking) {
      ctx.fillRect(-5 + eyeOffsetX, -23, 4, 1.8);
      ctx.fillRect(2 + eyeOffsetX, -23, 4, 1.8);
    } else {
      ctx.beginPath();
      ctx.arc(-3 + eyeOffsetX, -23, 2.2, 0, Math.PI * 2);
      ctx.arc(4 + eyeOffsetX, -23, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little bubble antenna on top of hood
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.lineTo(-p.facing * 2, -39);
    ctx.stroke();
    ctx.fillStyle = "#67e8f9";
    ctx.beginPath();
    ctx.arc(-p.facing * 2, -40, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawParticlesAndText() {
    for (const pt of game.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (pt.ring) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r + 1.5, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const ft of game.floatingTexts) {
      const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "900 14px sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(15, 23, 42, 0.8)";
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function render() {
    const theme = game.levelDef ? game.levelDef.theme : "sunny";
    drawBackground(theme);

    if (!game.levelDef) return;

    drawPlatforms(theme);
    drawGhostHints();
    drawSwitches();
    drawCheckpoints();
    drawExitDoor();
    drawGems();
    drawHazards();
    drawBubbles();
    drawPlayer();
    drawTutorialSigns();
    drawParticlesAndText();

    // Helpful nudge if player spent all bubbles in Level 2
    if (game.state === STATES.PLAYING && game.outOfBubblesTimer > 1.8) {
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
      drawRoundedRect(CANVAS_W / 2 - 145, 16, 290, 30, 12);
      ctx.fill();
      ctx.fillStyle = "#fda4af";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Out of Bubbles! Press R to Restart Level", CANVAS_W / 2, 31);
      ctx.restore();
    }
  }

  // ==================== MAIN ANIMATION LOOP ====================
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    updateAmbient(dt);
    if (game.state === STATES.PLAYING) {
      updateGameplay(dt);
    }
    render();

    requestAnimationFrame(loop);
  }

  // ==================== INPUT & UI WIRING ====================
  window.addEventListener("keydown", (e) => {
    const target = e.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.matches("input, textarea, select"))
    ) {
      return;
    }

    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      if (game.state !== STATES.PLAYING) return;
      if (e.code === "ArrowLeft") e.preventDefault();
      keys.left = true;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      if (game.state !== STATES.PLAYING) return;
      if (e.code === "ArrowRight") e.preventDefault();
      keys.right = true;
    } else if (e.code === "Space") {
      if (game.state === STATES.PLAYING) {
        e.preventDefault();
        if (!e.repeat) jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    } else if (e.code === "KeyE") {
      if (game.state === STATES.PLAYING && !e.repeat) {
        tryCreateBubble();
      }
    } else if (e.code === "Escape") {
      if (game.state === STATES.PLAYING) {
        pauseLevelLabel.textContent = `Level ${game.levelDef.fullName}`;
        setState(STATES.PAUSED);
      } else if (game.state === STATES.PAUSED) {
        setState(STATES.PLAYING);
      }
    } else if (e.code === "KeyR") {
      if (
        !e.repeat &&
        (game.state === STATES.PLAYING ||
          game.state === STATES.PAUSED ||
          game.state === STATES.GAME_OVER)
      ) {
        restartCurrentLevel();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      keys.left = false;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      keys.right = false;
    }
  });

  window.addEventListener("blur", () => {
    keys.left = false;
    keys.right = false;
    clearTouchStates();
    pauseForInterruption();
  });

  function pauseForInterruption() {
    if (game.state !== STATES.PLAYING) return;
    pauseLevelLabel.textContent = `Level ${game.levelDef.fullName}`;
    setState(STATES.PAUSED);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseForInterruption();
  });

  // Mobile / Touch Controls (supports multi-touch pointer events)
  const leftPointers = new Set();
  const rightPointers = new Set();
  const jumpPointers = new Set();
  const bubblePointers = new Set();

  function syncTouchMove() {
    keys.left = leftPointers.size > 0;
    keys.right = rightPointers.size > 0;
    touchLeftBtn.classList.toggle("active", leftPointers.size > 0);
    touchRightBtn.classList.toggle("active", rightPointers.size > 0);
  }

  function clearTouchStates() {
    leftPointers.clear();
    rightPointers.clear();
    jumpPointers.clear();
    bubblePointers.clear();
    touchLeftBtn.classList.remove("active");
    touchRightBtn.classList.remove("active");
    touchJumpBtn.classList.remove("active");
    touchBubbleBtn.classList.remove("active");
  }

  function bindHoldButton(btn, pointerSet) {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (game.state !== STATES.PLAYING) return;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch (_) {}
      pointerSet.add(e.pointerId);
      syncTouchMove();
    });

    const release = (e) => {
      if (pointerSet.delete(e.pointerId)) {
        syncTouchMove();
      }
    };

    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("lostpointercapture", release);
  }

  bindHoldButton(touchLeftBtn, leftPointers);
  bindHoldButton(touchRightBtn, rightPointers);

  function bindActionButton(btn, pointerSet, action) {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (game.state !== STATES.PLAYING) return;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch (_) {}
      pointerSet.add(e.pointerId);
      btn.classList.add("active");
      action();
    });

    const release = (e) => {
      if (!pointerSet.delete(e.pointerId)) return;
      btn.classList.toggle("active", pointerSet.size > 0);
    };

    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("lostpointercapture", release);
  }

  bindActionButton(touchJumpBtn, jumpPointers, () => {
    jumpBufferTimer = JUMP_BUFFER_TIME;
  });
  bindActionButton(touchBubbleBtn, bubblePointers, tryCreateBubble);

  // Buttons
  document.getElementById("btn-play").addEventListener("click", () => startLevel(0, true));
  document.getElementById("btn-level-select").addEventListener("click", () => setState(STATES.LEVEL_SELECT));
  document.getElementById("btn-levels-back").addEventListener("click", () => setState(STATES.MENU));
  document.getElementById("btn-start-lvl-1").addEventListener("click", () => startLevel(0, true));
  document.getElementById("btn-start-lvl-2").addEventListener("click", () => startLevel(1, true));

  document.getElementById("btn-pause-hud").addEventListener("click", () => {
    if (game.state === STATES.PLAYING) {
      pauseLevelLabel.textContent = `Level ${game.levelDef.fullName}`;
      setState(STATES.PAUSED);
    }
  });
  document.getElementById("btn-restart-hud").addEventListener("click", restartCurrentLevel);

  function updateMuteButton() {
    const isMuted = window.soundFX.muted || window.soundFX.volume === 0;
    btnMute.textContent = isMuted ? "🔇" : "🔊";
    btnMute.setAttribute("aria-label", isMuted ? "Sound off" : "Sound on");
    btnMute.setAttribute("aria-pressed", String(isMuted));
  }

  soundVolume.value = String(Math.round(window.soundFX.volume * 100));
  soundVolumeValue.textContent = `${soundVolume.value}%`;
  soundVolume.addEventListener("input", () => {
    const volume = window.soundFX.setVolume(Number(soundVolume.value) / 100);
    soundVolumeValue.textContent = `${Math.round(volume * 100)}%`;
    updateMuteButton();
  });

  hapticsToggle.checked = game.hapticsEnabled;
  hapticsToggle.addEventListener("change", () => {
    game.hapticsEnabled = hapticsToggle.checked;
    try {
      window.localStorage.setItem(HAPTICS_KEY, String(game.hapticsEnabled));
    } catch {}
  });

  assistToggle.checked = game.assistMode;
  assistToggle.addEventListener("change", () => {
    game.assistMode = assistToggle.checked;
    try {
      window.localStorage.setItem(ASSIST_KEY, String(game.assistMode));
    } catch {}
  });

  updateMuteButton();
  btnMute.addEventListener("click", () => {
    window.soundFX.toggleMute();
    updateMuteButton();
  });

  document.getElementById("btn-resume").addEventListener("click", () => setState(STATES.PLAYING));
  document.getElementById("btn-pause-restart").addEventListener("click", restartCurrentLevel);
  document.getElementById("btn-pause-levels").addEventListener("click", () => setState(STATES.LEVEL_SELECT));
  document.getElementById("btn-pause-menu").addEventListener("click", () => setState(STATES.MENU));

  document.getElementById("btn-next-level").addEventListener("click", () => startLevel(game.levelIndex + 1, false));
  document.getElementById("btn-complete-replay").addEventListener("click", restartCurrentLevel);
  document.getElementById("btn-complete-menu").addEventListener("click", () => setState(STATES.MENU));

  document.getElementById("btn-gameover-retry").addEventListener("click", restartCurrentLevel);
  document.getElementById("btn-gameover-levels").addEventListener("click", () => setState(STATES.LEVEL_SELECT));
  document.getElementById("btn-gameover-menu").addEventListener("click", () => setState(STATES.MENU));

  document.getElementById("btn-victory-replay").addEventListener("click", () => startLevel(0, true));
  document.getElementById("btn-victory-levels").addEventListener("click", () => setState(STATES.LEVEL_SELECT));
  document.getElementById("btn-victory-menu").addEventListener("click", () => setState(STATES.MENU));

  // Initialize Level 1 backdrop behind Main Menu & start RAF loop
  window.addEventListener("resize", resizeCanvasForDisplay);
  resizeCanvasForDisplay();
  loadLevel(0, true);
  setState(STATES.MENU);
  requestAnimationFrame(loop);
})();
