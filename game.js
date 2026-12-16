import { db, auth, authReady } from "./firebase-init.js";

import {
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js";

/* =====================================================
   CANVAS + DPR SETUP (LOCKED)
===================================================== */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

let DPR = 1;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const newDPR = Math.min(window.devicePixelRatio || 1, 2);

  const newWidth = Math.round(rect.width * newDPR);
  const newHeight = Math.round(rect.height * newDPR);

  // Skip unnecessary canvas resets
  if (
    canvas.width === newWidth &&
    canvas.height === newHeight &&
    DPR === newDPR
  ) return;

  DPR = newDPR;

  canvas.width = newWidth;
  canvas.height = newHeight;

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  initBackground();
}

function gameWidth()  { return canvas.width / DPR; }
function gameHeight() { return canvas.height / DPR; }

let stars = [];
let snow = [];
let shootingStars = [];

let skyCache = null;

const player = {
  x: 80,
  y: 200,
  w: 48,
  h: 48,
  vy: 0
};

resizeCanvas();
window.addEventListener("resize", resizeCanvas);

/* =====================================================
   PLAYER SELECT OVERLAY (LOCKED)
===================================================== */
const overlay = document.getElementById("playerOverlay");
const teamButtons = document.querySelectorAll(".teamBtn");
const idSection = document.getElementById("idSection");
const idList = document.getElementById("idList");
const preview = document.getElementById("playerPreview");
const playBtn = document.getElementById("playBtn");
const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const playerIdLabel = document.getElementById("playerIdLabel");
const changePlayerBtn = document.getElementById("changePlayerBtn");

const ALT_LABELS = { A: "α (ALT)", B: "β (ALT)" };
const displayPlayerId = id =>
  id.replace(/-([AB]) \(ALT\)$/, (_, letter) => `-${ALT_LABELS[letter]}`);

// restore player label on reload
const savedPlayer = localStorage.getItem("playerId");
if (savedPlayer) {
  playerIdLabel.textContent = "Player: " + displayPlayerId(savedPlayer);
}

let selectedTeam = null;
let selectedId = null;
let hasPlayer = false;

const TEAM_IDS = {
  R: ["4", "6", "10", "21", "25", "28", "30", "34", "35", "38", "A", "B"],
  G: ["2", "13", "14", "15", "18", "20", "24", "26", "31", "37", "A", "B"],
  Y: ["3", "5", "7", "8", "9", "19", "22", "32", "39", "40", "A", "B"],
  B: ["1", "11", "12", "16", "17", "23", "27", "29", "33", "36", "A", "B"],
  Guest: ["0"],
  Dev: ["G", "S", "J"]
};

/* =====================================================
   GAME STATE
===================================================== */
let started = false;
let gameOver = false;

let score = 0;
let bestScore = 0;

let lastSpeedLevel = 0;

let obstacles = [];
let spawnX = 0;

let mountainX = 0;
let steamX = 0;

let hopSteam = [];
let squash = 1;
let squashSpeed = 0;

let banner = null;
let lastRankShown = null;

let deathFade = 0;

/* ===== PLAYER SETTER ===== */
function setPlayer(playerId) {
  localStorage.setItem("playerId", playerId);
  playerIdLabel.textContent = "Player: " + displayPlayerId(playerId);

// load best score
  const savedBoard = JSON.parse(localStorage.getItem("scoreboard") || "[]");
  const entry = savedBoard.find(e => e.id === playerId);
  bestScore = entry ? entry.score : 0;

}

/* =====================================================
   RANKS (LOCKED)
===================================================== */
const RANKS = [
  { score: 25,   name: "Steam Hopper" },
  { score: 50,   name: "Onsen Ace" },
  { score: 75,   name: "Steam Master" },
  { score: 100,  name: "Onsen Overlord" },
  { score: 250,  name: "King of the Onsen" },
  { score: 500,  name: "Onsen Legend" },
  { score: 1000, name: "Onsen God" }
];

function getRankForScore(score) {
  let best = null;
  for (const r of RANKS) {
    if (score >= r.score) best = r.name;
  }
  return best;
}


/* =====================================================
   PLAYER SELECT OVERLAY CONTROL
===================================================== */
function showOverlayOnLoad() {
  // Always force player selection on page load
  hasPlayer = false;
  started = false;
  gameOver = false;

  // HARD RESET GAME STATE
  score = 0;
  obstacles = [];
  spawnX = 0;

  player.vy = 0;
  player.y = 200;

  overlay.classList.remove("hidden");

  // reset overlay UI
  preview.textContent = "";
  playBtn.classList.add("hidden");
}

// Run once on page load
showOverlayOnLoad();



teamButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    teamButtons.forEach(b => b.classList.remove("selected"));
    btn.classList.add("selected");

    selectedTeam = btn.dataset.team;
    selectedId = null;

    preview.textContent = "";
    playBtn.classList.add("hidden");

    idList.innerHTML = "";
    idSection.classList.remove("hidden");

    TEAM_IDS[selectedTeam].forEach(id => {
      const b = document.createElement("button");

      // label rules
      if (selectedTeam === "Guest") b.textContent = "Guest";
      else if (id === "A" || id === "B") b.textContent = ALT_LABELS[id];
      else b.textContent = id;

      b.addEventListener("click", () => {
        [...idList.children].forEach(x => x.classList.remove("selected"));
        b.classList.add("selected");

        selectedId = id;
        if (selectedTeam === "Guest") {
  preview.textContent = "Guest";
} else if (id === "A" || id === "B") {
  preview.textContent = `${selectedTeam}-${ALT_LABELS[id]}`;
} else {
  preview.textContent = `${selectedTeam}-${id}`;
}
        playBtn.classList.remove("hidden");
      });

      idList.appendChild(b);
    });
  });
});

playBtn.addEventListener("click", () => {
  let pid;

  if (selectedTeam === "Guest") {
    pid = "Guest";
  } else if (selectedId === "A" || selectedId === "B") {
    pid = `${selectedTeam}-${selectedId} (ALT)`;
  } else {
    pid = `${selectedTeam}-${selectedId}`;
  }

  setPlayer(pid);
  resetGame();
  hasPlayer = true;

  overlay.classList.add("hidden");

});


/* =====================================================
   CHANGE BUTTON
===================================================== */
changePlayerBtn.addEventListener("click", () => {
  // show overlay
  overlay.classList.remove("hidden");

  // HARD RESET GAME STATE
  hasPlayer = false;
  started = false;
  gameOver = false;

  score = 0;
  player.vy = 0;
  player.y = 200;

  obstacles = [];
  spawnX = 0;
  deathFade = 0;   // ← FIX

  // reset overlay UI
  preview.textContent = "";
  playBtn.classList.add("hidden");
});

/* =====================================================
   GAME CONSTANTS (LOCKED)
===================================================== */
const GRAVITY = 0.55;
const JUMP = -8;
const GAP = 150;
let SPEED = 2.5;
const SPAWN_DISTANCE = 270;

const OB_W = 80;

/* =====================================================
   ASSETS
===================================================== */
const kokkyImg = new Image(); kokkyImg.src = "kokky.png";
const bambooImg = new Image(); bambooImg.src = "bamboo.png";   // NEW
const mountainsImg = new Image(); mountainsImg.src = "mountains.png";
const steamImg = new Image();     steamImg.src     = "steam.png";

/* =====================================================
   BACKGROUND (stars + snow) init (size dependent)
===================================================== */

function initBackground() {
  const W = gameWidth();
  const H = gameHeight();

  // Rebuild cached sky on resize or restart
  skyCache = null;

// twinkling stars (visible but calm)
stars = Array.from({ length: 35 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H * 0.6,
  r: Math.random() * 1.6 + 0.8,
  c: Math.random() < 0.65 ? "#ffd966" : "#ffffff",

  baseAlpha: Math.random() * 0.45 + 0.35,
  phase: Math.random() * Math.PI * 2,
  twinkleSpeed: Math.random() * 0.02 + 0.006
}));

  // layered snow
snow = Array.from({ length: 45 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,

  r: Math.random() * 2.5 + 0.8,      // size variation
  vy: Math.random() * 0.4 + 0.3,     // fall speed
  vx: Math.random() * 0.3 - 0.15,    // wind drift

  alpha: Math.random() * 0.5 + 0.4,  // softness
  sway: Math.random() * Math.PI * 2, // side-to-side motion
  swaySpeed: Math.random() * 0.01 + 0.005
}));

  // keep player in bounds after resize
  player.y = Math.min(Math.max(player.y, 0), H - player.h);
}
initBackground();

/* =====================================================
   INPUT
===================================================== */
const STEP_MS = 1000 / 60;
let physicsTime = null;
let pendingJump = null;

document.addEventListener("visibilitychange", () => {
  physicsTime = null;
  pendingJump = null;
});

function doJump(at = performance.now()) {

  // must pick player first
  if (!hasPlayer) return;

  if (gameOver) resetGame();

  if (!started) {
    started = true;
    spawnX = gameWidth() + OB_W + 40;
    physicsTime = null;
  }

  pendingJump = at;
}

function applyJump() {
  player.vy = JUMP;
  pendingJump = null;

  // hop steam near foot
  hopSteam.push({
    x: player.x + player.w * 0.55,
    y: player.y + player.h - 3,
    life: 14
  });

   // Temporarily disable hop squash
squash = 1;
squashSpeed = 0;
   
}

window.addEventListener("keydown", e => {
  if (e.code === "Space") doJump(e.timeStamp);
});

// Unified mobile and desktop input
canvas.addEventListener("pointerdown", e => {
  if (!e.isPrimary) return;
  if (e.button !== 0) return;

  doJump(e.timeStamp);
}, { passive: true });

/* =====================================================
   HELPERS
===================================================== */
function resetGame() {
  // Reset gameplay timing
  physicsTime = null;
  pendingJump = null;

  // Reset player
  player.y = 200;
  player.vy = 0;

  // Reset game state
  obstacles = [];
  spawnX = 0;
  score = 0;
  started = false;
  gameOver = false;

  // Reset difficulty
  SPEED = 2.5;
  lastSpeedLevel = 0;

  // Reset visual effects
  deathFade = 0;
  lastRankShown = null;
  banner = null;
  hopSteam.length = 0;

  // New sky every game
  initBackground();
}

function spawnObstacle() {
  const W = gameWidth();
  const H = gameHeight();

const minY = 80;                 // allow higher gaps
const maxY = H - GAP - 180;      // allow lower gaps

let gapY = Math.random() * (maxY - minY) + minY;

// sometimes force extreme top/bottom gaps
if (Math.random() < 0.25) {
  if (Math.random() < 0.5) {
    gapY = minY + Math.random() * 40;           // near top
  } else {
    gapY = maxY - Math.random() * 40;           // near bottom
  }
}


  obstacles.push({
    x: spawnX,
    gapY,
    passed: false
  });

  spawnX += SPAWN_DISTANCE;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

/* =====================================================
   DRAW: SKY + MOON (your code)
===================================================== */
function drawStaticSky(ctx) {
  const W = gameWidth();
  const H = gameHeight();

  // gradient sky
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#0A1633");
  grad.addColorStop(1, "#000814");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

// stars (static, calm – no twinkle, no glow)
for (const s of stars) {
  ctx.globalAlpha = s.baseAlpha;
  ctx.fillStyle = s.c;

  ctx.beginPath();
  ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
  ctx.fill();
}
ctx.globalAlpha = 1;

  // moon with warm color + slight texture (YOUR CODE)
  ctx.save();
  const moonX = W - 80;
  const moonY = 80;
  const moonR = 26;
  const moonGrad = ctx.createRadialGradient(
    moonX-8, moonY-8, 4,
    moonX, moonY, moonR+6
  );
  moonGrad.addColorStop(0, "#fff9d9");
  moonGrad.addColorStop(1, "#bba86a");
  ctx.fillStyle = moonGrad;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI*2);
  ctx.fill();

  ctx.globalAlpha = 0.25;
  ctx.fillStyle = "#d8c78a";
  ctx.beginPath();
  ctx.arc(moonX-8, moonY-6, 6, 0, Math.PI*2);
  ctx.arc(moonX+5, moonY+4, 4, 0, Math.PI*2);
  ctx.arc(moonX+10, moonY-10, 3, 0, Math.PI*2);

  ctx.fill();
  ctx.restore();
}

function drawSkyAndMoon() {
  const W = gameWidth();
  const H = gameHeight();

  // Generate static sky only when needed
  if (!skyCache) {
    skyCache = document.createElement("canvas");
    skyCache.width = canvas.width;
    skyCache.height = canvas.height;

    const skyCtx = skyCache.getContext("2d");
    skyCtx.setTransform(DPR, 0, 0, DPR, 0, 0);

    drawStaticSky(skyCtx);
  }

  // Draw cached background
  ctx.drawImage(skyCache, 0, 0, W, H);

  // Soft snow
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.shadowBlur = 0;

  for (const f of snow) {
    ctx.globalAlpha = f.alpha;

    ctx.beginPath();
    ctx.ellipse(
      f.x,
      f.y,
      f.r,
      f.r * 0.7,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.restore();
}

/* =====================================================
   DRAW: MOUNTAINS + STEAM
===================================================== */
function drawMountainsAndSteam() {
  const W = gameWidth();
  const H = gameHeight();

  // --- TUNING (only change these later) ---
  const MOUNTAIN_H = 160;
  const MOUNTAIN_Y = H - 240;   // a bit higher than before

  const STEAM_DRAW_H = 180;     // baseline (try 160–220)
  const STEAM_ALPHA  = 0.65;    // baseline (0.55–0.75)
  const STEAM_OVERLAP = 18;     // overlap mountains a bit (10–30)
  // ---------------------------------------

  // mountains (background)
  ctx.drawImage(mountainsImg, mountainX,     MOUNTAIN_Y, W, MOUNTAIN_H);
  ctx.drawImage(mountainsImg, mountainX + W, MOUNTAIN_Y, W, MOUNTAIN_H);

  // steam/onsen (foreground) - tile using real width
  ctx.globalAlpha = STEAM_ALPHA;

  const scale = STEAM_DRAW_H / steamImg.height;
  const tileW = steamImg.width * scale;

  // anchor to bottom, then lift a bit to overlap mountains
  const steamY = H - STEAM_DRAW_H;

  let startX = steamX % tileW;
  if (startX > 0) startX -= tileW;

  for (let x = startX; x < W + tileW; x += tileW) {
    ctx.drawImage(steamImg, x, steamY, tileW, STEAM_DRAW_H);
  }

  ctx.globalAlpha = 1;
}

/* =====================================================
   DRAW: OBSTACLES
===================================================== */
function drawObstacle(obs) {
  const H = gameHeight();

  // top
  ctx.drawImage(bambooImg, obs.x, 0, OB_W, obs.gapY);

  // bottom
  ctx.drawImage(
    bambooImg,
    obs.x,
    obs.gapY + GAP,
    OB_W,
    H - (obs.gapY + GAP)
  );
}

function checkRankUnlock() {
  let currentRank = null;

  // find the highest rank the score qualifies for
  for (const r of RANKS) {
    if (score >= r.score) {
      currentRank = r;
    }
  }

  // no rank unlocked yet
  if (!currentRank) return;

  // already shown this rank during this run
  if (lastRankShown === currentRank.score) return;

  // trigger banner ONCE
  lastRankShown = currentRank.score;

  banner = {
    text: currentRank.name,
    y: -60,
    life: 120,   // ~2 seconds
    alpha: 1,
    sparkles: createBannerSparkles()
  };
}

/* =====================================================
   BANNER SPARKLE HELPER
===================================================== */
function createBannerSparkles(count = 12) {
  return Array.from({ length: count }, () => ({
    x: Math.random(),          // 0–1 (relative position)
    y: Math.random(),
    r: Math.random() * 1.5 + 0.5,
    alpha: Math.random() * 0.4 + 0.4,
    pulse: Math.random() * Math.PI * 2
  }));
}

/* =====================================================
   MAIN LOOP
===================================================== */
const scoreValue = document.getElementById("scoreValue");
const bestValue = document.getElementById("bestValue");

let displayedScore;
let displayedBest;

let lastFrameTime = 0;
let fps = 0;
let frameCount = 0;
let fpsTimer = 0;
let worstFrame = 0;
let displayedWorst = 0;

/* =====================================================
   TIME-BASED GAME ENGINE
===================================================== */

function advanceGame(now, W, H) {
  if (!hasPlayer || gameOver) return;

  const elapsed = physicsTime === null
    ? STEP_MS
    : now - physicsTime;

  if (elapsed <= 0) return;

  physicsTime = now;

  // Prevent excessive movement after long interruptions
  const duration = elapsed > 150
    ? STEP_MS
    : Math.min(elapsed, 3 * STEP_MS);
  
  let cursor = now - duration;

  // Synchronize jumps with input timing
  const jumpAt = pendingJump === null
    ? Infinity
    : Math.min(now, pendingJump);

  // Divide delayed frames into smaller physics updates
  while (now - cursor > 0.00001 && !gameOver) {
    const end = Math.min(now, cursor + STEP_MS);

    if (pendingJump !== null && jumpAt <= end + 0.00001) {
      applyJump();
    }

    const fraction = (end - cursor) / STEP_MS;

    stepGame(
      Math.abs(fraction - 1) < 0.00001 ? 1 : fraction,
      W,
      H
    );

    cursor = end;
  }
}


/* =====================================================
   GAME OVER
===================================================== */

function finishRun() {
  if (gameOver) return;

  gameOver = true;
  pendingJump = null;

  const bestEver = saveScore();
  saveBestOnline(bestEver);
}


/* =====================================================
   PHYSICS + OBSTACLES + COLLISION
===================================================== */

function stepGame(dt, W, H) {

  // Player physics
  player.y += player.vy * dt
    + GRAVITY * dt * (dt + 1) / 2;

  player.vy += GRAVITY * dt;

  // Time-based bamboo movement
  const distance = SPEED * dt;

  // Spawn obstacles only after the first jump
  if (started) {
    while (spawnX <= W + OB_W + 40) {
      spawnObstacle();
    }

    spawnX -= distance;
  }

  // Player hitbox
  const left = player.x + 6;
  const right = player.x + player.w - 6;
  const top = player.y + 6;
  const bottom = player.y + player.h - 6;

  // Floor and ceiling collision
  let hit = player.y < 0 || player.y + player.h > H;

  for (const obs of obstacles) {

    // Move bamboo
    obs.x -= distance;

    // Scoring
    if (!obs.passed && obs.x + OB_W < player.x) {
      obs.passed = true;
      score++;

      checkRankUnlock();

      // Increase speed every 50 points
      const level = Math.floor(score / 50);

      if (level > lastSpeedLevel) {
        SPEED = Math.min(2.5 + level * 0.1, 3.5);
        lastSpeedLevel = level;
      }

      bestScore = Math.max(bestScore, score);
    }

    // Bamboo collision
    if (
      left < obs.x + OB_W &&
      right > obs.x &&
      (top < obs.gapY || bottom > obs.gapY + GAP)
    ) {
      hit = true;
    }
  }

  // Remove off-screen obstacles
  while (
    obstacles.length &&
    obstacles[0].x <= -OB_W - 100
  ) {
    obstacles.shift();
  }

  // Trigger game over once
  if (hit) finishRun();
}

/* =====================================================
   TEMPORARY BAMBOO COMPARISON TEST
===================================================== */

const bambooTest =
  new URLSearchParams(location.search).get("test") === "bamboo";

let testBamboo = null;
let testStartTime = null;

function drawBambooTest(now) {
  const W = gameWidth();
  const H = gameHeight();

  const bambooWidth = 80;
  const bambooHeight = 120;
  const distance = W + bambooWidth;
  const duration = distance / 150 * 1000;

  if (!testBamboo) {
    testStartTime = now;

    const rect = canvas.getBoundingClientRect();

    const testLayer = document.createElement("div");

    Object.assign(testLayer.style, {
      position: "fixed",
      left: rect.left + "px",
      top: rect.top + "px",
      width: rect.width + "px",
      height: rect.height + "px",
      overflow: "hidden",
      pointerEvents: "none",
      zIndex: "5"
    });

    document.body.appendChild(testLayer);

    testBamboo = document.createElement("img");
    testBamboo.src = "bamboo.png";

    Object.assign(testBamboo.style, {
      position: "absolute",
      left: "0px",
      top: H * 0.6 + "px",
      width: bambooWidth + "px",
      height: bambooHeight + "px",
      willChange: "transform",
      pointerEvents: "none"
    });

    testLayer.appendChild(testBamboo);

    const animation = testBamboo.animate(
      [
        { transform: `translate3d(${W}px, 0, 0)` },
        { transform: `translate3d(${-bambooWidth}px, 0, 0)` }
      ],
      {
        duration: duration,
        iterations: Infinity,
        easing: "linear"
      }
    );

    animation.startTime = now;
  }

  // Background
  ctx.fillStyle = "#0A1633";
  ctx.fillRect(0, 0, W, H);

  // Labels
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.font = "24px Handjet";
  ctx.textAlign = "center";

  ctx.fillText("CANVAS", W / 2, H * 0.15);
  ctx.fillText("WEB ANIMATIONS", W / 2, H * 0.55);

  ctx.fillStyle = "#ffd966";
  ctx.fillText("Tap repeatedly to compare", W / 2, H * 0.92);

  ctx.restore();

  // Canvas bamboo
  const progress = ((now - testStartTime) % duration) / duration;
  const x = W - progress * distance;

  ctx.drawImage(
    bambooImg,
    x,
    H * 0.2,
    bambooWidth,
    bambooHeight
  );
}

function loop(now = performance.now()) {
  if (lastFrameTime) {
    const delta = now - lastFrameTime;

    worstFrame = Math.max(worstFrame, delta);

    frameCount++;

    if (now - fpsTimer >= 500) {
      fps = Math.round(frameCount * 1000 / (now - fpsTimer));
      displayedWorst = Math.round(worstFrame);

      frameCount = 0;
      worstFrame = 0;
      fpsTimer = now;
    }
  }

  lastFrameTime = now;
  
  // Update UI only when scores change
  if (score !== displayedScore) {
    scoreValue.textContent = score;
    displayedScore = score;
  }

  if (bestScore !== displayedBest) {
    bestValue.textContent = bestScore;
    displayedBest = bestScore;
  }

  // Stop game simulation until player is chosen
  if (!hasPlayer) {
    ctx.clearRect(0, 0, gameWidth(), gameHeight());
    requestAnimationFrame(loop);
    return;
  }

    // Temporary bamboo comparison mode
  if (bambooTest) {
    drawBambooTest(now);
    requestAnimationFrame(loop);
    return;
  }
  
  const W = gameWidth();
  const H = gameHeight();

// ================= BACKGROUND =================
drawSkyAndMoon();
drawMountainsAndSteam();

 // update snow (always active)
for (const f of snow) {
  f.sway += f.swaySpeed;

  f.x += f.vx + Math.sin(f.sway) * 0.2;
  f.y += f.vy;

  if (f.y > H + 10) {
    f.y = -10;
    f.x = Math.random() * W;
  }
}

   // ================= SHOOTING STARS =================
if (Math.random() < 0.001) { // rarity control
  spawnShootingStar();
}

shootingStars.forEach(s => {
  s.x += s.vx;
  s.y += s.vy;
  s.life--;

  ctx.save();
  ctx.globalAlpha = Math.min(s.life / 20, 1);

  // glow trail
  ctx.strokeStyle = "#fff2b0";
  ctx.lineWidth = 2;
  ctx.shadowColor = "#ffd966";
  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(s.x - s.vx * 3, s.y - s.vy * 3);
  ctx.stroke();

  ctx.restore();
});

// remove dead stars
shootingStars = shootingStars.filter(s => s.life > 0);

// ================= PARALLAX =================
if (!gameOver) {
  mountainX -= 0.15;
  if (mountainX <= -W) mountainX = 0;

  // MUST match STEAM_DRAW_H in drawMountainsAndSteam()
  const STEAM_DRAW_H = 180;
  const scale = STEAM_DRAW_H / steamImg.height;
  const tileW = steamImg.width * scale;

  steamX -= 0.15;
  if (steamX <= -tileW) steamX += tileW;
}

    // ================= GAME SIMULATION =================
  advanceGame(now, W, H);

  // ================= DRAW OBSTACLES =================
  for (const obs of obstacles) {
    if (obs.x < W && obs.x + OB_W > 0) {
      drawObstacle(obs);
    }
  }
  
   // death fade
if (gameOver && deathFade < 0.5) {
  deathFade += 0.01;
}

  // ================= HOP STEAM =================
  hopSteam.forEach(p => {
    ctx.fillStyle = `rgba(255,255,255,${p.life / 24})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    p.life--;
  });
  hopSteam = hopSteam.filter(p => p.life > 0);

   // recover squash back to normal
if (squash < 1) {
  squash += squashSpeed;
  if (squash > 1) squash = 1;
}

  // ================= PLAYER =================
ctx.save();

const drawW = player.w;
const drawH = player.h * squash;

// keep feet in same place
const offsetY = player.h - drawH;

ctx.drawImage(
  kokkyImg,
  player.x,
  player.y + offsetY,
  drawW,
  drawH
);

ctx.restore();


  // ================= BANNER =================
   
drawBanner();   

  // ================= DEATH FADE =================
  if (deathFade > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${deathFade})`;
    ctx.fillRect(0, 0, gameWidth(), gameHeight());
    ctx.restore();
  }

  // Temporary FPS monitor
  ctx.save();
  ctx.fillStyle = "#00ff88";
  ctx.font = "14px monospace";
  ctx.textAlign = "left";
  ctx.fillText("FPS: " + fps, 10, 20);
  ctx.fillText("Max: " + displayedWorst + "ms", 10, 38);
  ctx.restore();

  requestAnimationFrame(loop);
}

loop();

/* =====================================================
   DRAW: RANK BANNER (CARD STYLE – POLISHED)
===================================================== */
function drawBanner() {
  if (!banner) return;

  const W = gameWidth();

  // target position (near moon height)
  const targetY = 40;

  // slide down gently
  if (banner.y < targetY) {
    banner.y += 2.5;
  }

  // fade out (~35 frames)
  if (banner.life < 35) {
  banner.alpha = banner.life / 35;
}

  const cardW = 220;
  const cardH = 64;
  const x = (W - cardW) / 2;
  const y = banner.y;

  ctx.save();
  ctx.globalAlpha = banner.alpha ?? 1;

  /* === SOFT GOLD GLOW === */
  ctx.shadowColor = "rgba(245, 215, 110, 0.6)";
  ctx.shadowBlur = 0;

  /* === GOLD GRADIENT CARD === */
  const grad = ctx.createLinearGradient(
    x,
    y,
    x,
    y + cardH
  );
  grad.addColorStop(0, "#fff2b0");
  grad.addColorStop(1, "#d6a94d");

  ctx.fillStyle = grad;
  roundRect(ctx, x, y, cardW, cardH, 14);
  ctx.fill();

  // remove glow for text & sparkles
  ctx.shadowBlur = 0;

  /* === TEXT === */
  ctx.fillStyle = "#0A1633"; // navy (sky color)
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.font = "18px Handjet";
ctx.fillText("Rank Up", W / 2, y + 26);

ctx.font = "24px Handjet";
ctx.fillText(banner.text, W / 2, y + 46);


// === STATIC SPARKLES (removed shimmer) ===
banner.sparkles.forEach(s => {
  ctx.fillStyle = `rgba(255,255,255,${s.alpha})`;
  ctx.beginPath();
  ctx.arc(
    x + s.x * cardW,
    y + s.y * cardH,
    s.r,
    0,
    Math.PI * 2
  );
  ctx.fill();
});

  ctx.restore();

  banner.life--;
  if (banner.life <= 0) banner = null;
}

/* =====================================================
   HELPER: ROUNDED RECTANGLE
===================================================== */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/* =====================================================
   HELPER: SHOOTING STARS
===================================================== */
function spawnShootingStar() {
  const W = gameWidth();
  const H = gameHeight();

  shootingStars.push({
    x: Math.random() * W * 0.8,
    y: Math.random() * H * 0.4,
    vx: Math.random() * 4 + 3,
    vy: Math.random() * 2 + 1,
    life: 40 + Math.random() * 20
  });
}

/* =====================================================
   SCORE SAVE
===================================================== */

function saveScore() {
  const playerId = localStorage.getItem("playerId");
  if (!playerId) return 0;

  let board = JSON.parse(localStorage.getItem("scoreboard") || "[]");

  const existing = board.find(e => e.id === playerId);

  let bestEver = score;

  if (existing) {
    // update high score if beaten
    if (score > existing.score) {
      existing.score = score;
    }

    bestEver = existing.score;

    // rank NEVER downgrades
    existing.rank = getRankForScore(existing.score) || "—";

  } else {
    board.push({
      id: playerId,
      score: score,
      rank: getRankForScore(score) || "—"
    });

    bestEver = score;
  }

  localStorage.setItem("scoreboard", JSON.stringify(board));
  return bestEver;
}



// ================= ONLINE SAVE =================

async function saveBestOnline(bestScore) {
  const playerId = localStorage.getItem("playerId");
  if (!playerId) return;

  try {
    // wait for anonymous auth
    if (!auth.currentUser) {
      await authReady;
    }

    const ref = doc(db, "scores", playerId);
    const snap = await getDoc(ref);
    const prev = snap.exists() ? (snap.data().score || 0) : 0;

    // only update if improved
    if (bestScore <= prev) return;

    await setDoc(
      ref,
      {
        id: playerId,
        score: bestScore,
        updatedAt: Date.now()
      },
      { merge: true }
    );

  } catch (err) {
    console.error("saveBestOnline error:", err);
  }
}

