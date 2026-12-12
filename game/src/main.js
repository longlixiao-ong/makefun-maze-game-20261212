// Starlight Labyrinth — game state, input and the main loop.
//
// You are the lantern keeper. In each of the eight realms a golden key
// is hidden somewhere in the maze and the star door stays locked until
// you hold it. Gems reward detours into dead ends, sentinels patrol
// the corridors and cost you a heart on contact, and the later realms
// dim your lantern to a small pool of light (the minimap remembers
// where you have been).
//
// Controls: WASD / arrow keys, swipe, or the on-screen pad.
// P or Esc pauses, R restarts the level, M mutes.

import { makeRng, levelSeed } from "./rng.js";
import {
  generateMaze,
  distancesFrom,
  findPath,
  deadEnds,
  openNeighbours,
  hasWall,
  DIRS,
} from "./maze.js";
import { LEVELS, SCORE } from "./levels.js";
import { sfx, unlockAudio, setMuted, isMuted } from "./audio.js";
import {
  drawBackdrop,
  drawFloor,
  drawWalls,
  drawStartPad,
  drawDoor,
  drawKeyItem,
  drawGems,
  drawHearts,
  drawSentinel,
  drawPlayer,
  drawParticles,
  drawFloaters,
  drawFog,
  drawHud,
  drawMinimap,
  drawTouchPad,
} from "./render.js";
import {
  drawTitle,
  titleButtons,
  drawPause,
  pauseButtons,
  drawLevelClear,
  clearButtons,
  drawGameOver,
  overButtons,
  drawVictory,
  victoryButtons,
  drawButton,
} from "./screens.js";

const canvas = document.getElementById("game");
const g = canvas.getContext("2d");
const statusEl = document.getElementById("status");

const params = new URLSearchParams(location.search);
const SHOT = params.get("shot") || "";
const BASE_SEED = Number(params.get("seed") || 20261212) >>> 0;

const view = { w: 1280, h: 720, hudH: 76 };
let dpr = 1;

const stars = [];
{
  const rng = makeRng(987654321);
  for (let i = 0; i < 140; i++) {
    stars.push({
      x: rng.next(),
      y: rng.next(),
      r: rng.range(0.6, 2.1),
      alpha: rng.range(0.25, 0.9),
      speed: rng.range(0.6, 2.4),
      phase: rng.range(0, Math.PI * 2),
    });
  }
}

function loadBest() {
  try {
    return Number(localStorage.getItem("starlight-labyrinth-best") || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem("starlight-labyrinth-best", String(value));
  } catch {
    // Private mode etc.: the game simply forgets.
  }
}

const game = {
  mode: "title", // title | playing | paused | clear | over | victory
  levelIndex: 0,
  score: 0,
  best: loadBest(),
  hearts: 3,
  maxHearts: 3,
  totalElapsed: 0,
  totalGems: 0,
  time: 0,
  shake: 0,
  tally: null,
  isBest: false,
  // Per-level state, rebuilt by startLevel().
  grid: null,
  theme: LEVELS[0].theme,
  levelName: LEVELS[0].name,
  parSeconds: LEVELS[0].parSeconds,
  lantern: 0,
  start: { x: 0, y: 0 },
  door: { x: 0, y: 0 },
  key: null,
  hasKey: false,
  doorOpen: 0,
  gems: [],
  gemHearts: [],
  sentinels: [],
  explored: null,
  elapsed: 0,
  hitsThisLevel: 0,
  gemCombo: 0,
  comboTimer: 0,
  player: null,
  particles: [],
  floaters: [],
  layout: { ox: 0, oy: 0, cell: 40 },
  message: "",
  messageTimer: 0,
};

function announce(text) {
  statusEl.textContent = text;
  game.message = text;
  game.messageTimer = 3.2;
}

// --- Level construction -------------------------------------------------

function pickFarCells(grid, rng, fromX, fromY, count, minDist, taken) {
  const dist = distancesFrom(grid, fromX, fromY);
  const cells = [];
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      const d = dist[y * grid.cols + x];
      if (d >= minDist && !taken.has(`${x},${y}`)) cells.push({ x, y, d });
    }
  }
  cells.sort((a, b) => b.d - a.d);
  const pool = cells.slice(0, Math.max(count * 6, 12));
  return rng.shuffle(pool).slice(0, count);
}

function startLevel(levelIndex, keepScore) {
  const level = LEVELS[levelIndex];
  const rng = makeRng(levelSeed(BASE_SEED, levelIndex));
  const grid = generateMaze(level.cols, level.rows, level.algorithm, rng, level.braid);

  const start = { x: 0, y: grid.rows - 1 };
  const distFromStart = distancesFrom(grid, start.x, start.y);

  // The door goes to (nearly) the farthest reachable cell.
  let door = { x: grid.cols - 1, y: 0 };
  let bestDist = -1;
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      const d = distFromStart[y * grid.cols + x];
      if (d > bestDist) {
        bestDist = d;
        door = { x, y };
      }
    }
  }

  const taken = new Set([`${start.x},${start.y}`, `${door.x},${door.y}`]);

  // The key hides in a dead end well away from both start and door.
  const distFromDoor = distancesFrom(grid, door.x, door.y);
  const keySpots = deadEnds(grid)
    .filter((c) => !taken.has(`${c.x},${c.y}`))
    .map((c) => ({
      ...c,
      score:
        Math.min(distFromStart[c.y * grid.cols + c.x], distFromDoor[c.y * grid.cols + c.x]) +
        rng.range(0, 6),
    }))
    .sort((a, b) => b.score - a.score);
  const keyCell =
    keySpots.length > 0
      ? keySpots[Math.floor(rng.next() * Math.min(3, keySpots.length))]
      : pickFarCells(grid, rng, start.x, start.y, 1, 6, taken)[0];
  const key = { x: keyCell.x, y: keyCell.y, taken: false };
  taken.add(`${key.x},${key.y}`);

  // Gems prefer dead ends, then anywhere a little off the path.
  const gemCells = [];
  for (const c of rng.shuffle(deadEnds(grid))) {
    if (gemCells.length >= level.gems) break;
    if (!taken.has(`${c.x},${c.y}`) && distFromStart[c.y * grid.cols + c.x] >= 3) {
      gemCells.push(c);
      taken.add(`${c.x},${c.y}`);
    }
  }
  if (gemCells.length < level.gems) {
    for (const c of pickFarCells(grid, rng, start.x, start.y, level.gems - gemCells.length, 4, taken)) {
      gemCells.push(c);
      taken.add(`${c.x},${c.y}`);
    }
  }
  const gems = gemCells.map((c, i) => ({
    x: c.x,
    y: c.y,
    taken: false,
    kind: i,
    phase: rng.range(0, Math.PI * 2),
  }));

  const heartCells = pickFarCells(grid, rng, start.x, start.y, level.hearts, 8, taken);
  const gemHearts = heartCells.map((c) => ({
    x: c.x,
    y: c.y,
    taken: false,
    phase: rng.range(0, Math.PI * 2),
  }));
  for (const c of heartCells) taken.add(`${c.x},${c.y}`);

  // Sentinels start far from the keeper and patrol between far cells.
  const sentinelCells = pickFarCells(grid, rng, start.x, start.y, level.sentinels, 9, taken);
  const sentinels = sentinelCells.map((c, i) => ({
    x: c.x + 0.5,
    y: c.y + 0.5,
    cellX: c.x,
    cellY: c.y,
    path: [],
    speed: level.sentinelSpeed * rng.range(0.92, 1.08),
    dirX: 0,
    dirY: 1,
    alert: 0,
    phase: i * 1.7,
    repath: rng.range(0, 1),
    warnCooldown: 0,
  }));

  game.levelIndex = levelIndex;
  game.grid = grid;
  game.theme = level.theme;
  game.levelName = level.name;
  game.parSeconds = level.parSeconds;
  game.lantern = level.lantern;
  game.start = start;
  game.door = door;
  game.key = key;
  game.hasKey = false;
  game.doorOpen = 0;
  game.gems = gems;
  game.gemHearts = gemHearts;
  game.sentinels = sentinels;
  game.explored = new Uint8Array(grid.cols * grid.rows);
  game.elapsed = 0;
  game.hitsThisLevel = 0;
  game.gemCombo = 0;
  game.comboTimer = 0;
  game.particles = [];
  game.floaters = [];
  if (!keepScore) {
    game.score = 0;
    game.hearts = game.maxHearts;
    game.totalElapsed = 0;
    game.totalGems = 0;
    game.isBest = false;
  }
  game.player = {
    x: start.x + 0.5,
    y: start.y + 0.5,
    cellX: start.x,
    cellY: start.y,
    dirX: 1,
    dirY: 0,
    moving: false,
    invulnerable: 0,
    stepTimer: 0,
  };
  markExplored();
  computeLayout();
  announce(`Level ${levelIndex + 1}: ${level.name}. Find the golden key!`);
}

function markExplored() {
  const { grid, player } = game;
  if (!grid || !player) return;
  const radius = game.lantern > 0 ? Math.ceil(game.lantern) : 3;
  for (let y = player.cellY - radius; y <= player.cellY + radius; y++) {
    for (let x = player.cellX - radius; x <= player.cellX + radius; x++) {
      if (x < 0 || y < 0 || x >= grid.cols || y >= grid.rows) continue;
      if (Math.hypot(x - player.cellX, y - player.cellY) <= radius + 0.5) {
        game.explored[y * grid.cols + x] = 1;
      }
    }
  }
}

// --- Layout -------------------------------------------------------------

function computeLayout() {
  view.hudH = Math.max(58, Math.min(84, view.h * 0.115));
  if (!game.grid) return;
  const margin = 14;
  const availW = view.w - margin * 2;
  const availH = view.h - view.hudH - margin * 1.4;
  const cell = Math.floor(Math.min(availW / game.grid.cols, availH / game.grid.rows));
  const boardW = cell * game.grid.cols;
  const boardH = cell * game.grid.rows;
  game.layout = {
    cell,
    ox: Math.round((view.w - boardW) / 2),
    oy: Math.round(view.hudH + (availH - boardH) / 2 + margin * 0.4),
  };
}

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  computeLayout();
}
window.addEventListener("resize", resize);

// --- Effects ------------------------------------------------------------

function burst(cellX, cellY, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random() * 0.6) * (speed || 2.2);
    game.particles.push({
      x: cellX,
      y: cellY,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 0.6,
      life: 0.55 + Math.random() * 0.45,
      maxLife: 1,
      size: 0.045 + Math.random() * 0.05,
      color,
    });
  }
}

function floater(cellX, cellY, text, color) {
  game.floaters.push({ x: cellX, y: cellY - 0.4, text, color, life: 1.15 });
}

function addScore(points, cellX, cellY, label, color) {
  game.score += points;
  floater(cellX, cellY, label || `+${points}`, color || "#ffe66d");
}

// --- Input --------------------------------------------------------------

const keysDown = new Set();
const touchPad = { visible: false, cx: 0, cy: 0, r: 44, activeDx: 0, activeDy: 0 };
let pointer = { x: -1, y: -1, down: false };
let swipeStart = null;
let swipeDir = null;

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

function currentButtons() {
  if (game.mode === "title") return titleButtons(view);
  if (game.mode === "paused") return pauseButtons(view);
  if (game.mode === "clear") return clearButtons(view, game.levelIndex >= LEVELS.length - 1);
  if (game.mode === "over") return overButtons(view);
  if (game.mode === "victory") return victoryButtons(view);
  return [];
}

function activateButton(id) {
  unlockAudio();
  sfx.click();
  if (id === "start" || id === "retry" || id === "again") {
    startLevel(0, false);
    game.mode = "playing";
  } else if (id === "resume") {
    game.mode = "playing";
  } else if (id === "restart") {
    startLevel(game.levelIndex, true);
    game.mode = "playing";
  } else if (id === "quit") {
    game.mode = "title";
    startLevel(0, false);
  } else if (id === "next") {
    if (game.levelIndex >= LEVELS.length - 1) {
      finishRun(true);
    } else {
      startLevel(game.levelIndex + 1, true);
      game.mode = "playing";
    }
  }
}

window.addEventListener("keydown", (event) => {
  if (KEY_DIRS[event.code]) {
    keysDown.add(event.code);
    event.preventDefault();
    unlockAudio();
    return;
  }
  if (event.repeat) return;
  unlockAudio();
  if (event.code === "KeyM") {
    setMuted(!isMuted());
    announce(isMuted() ? "Sound off" : "Sound on");
  } else if (event.code === "KeyP" || event.code === "Escape") {
    if (game.mode === "playing") game.mode = "paused";
    else if (game.mode === "paused") game.mode = "playing";
  } else if (event.code === "KeyR") {
    if (game.mode === "playing" || game.mode === "paused") {
      startLevel(game.levelIndex, true);
      game.mode = "playing";
    }
  } else if (event.code === "Enter" || event.code === "Space") {
    const buttons = currentButtons();
    if (buttons.length > 0) {
      activateButton(buttons[0].id);
      event.preventDefault();
    }
  }
});
window.addEventListener("keyup", (event) => keysDown.delete(event.code));
window.addEventListener("blur", () => {
  keysDown.clear();
  if (game.mode === "playing") game.mode = "paused";
});

function padGeometry() {
  touchPad.r = Math.max(38, Math.min(54, view.w * 0.05));
  touchPad.cx = touchPad.r * 2.1;
  touchPad.cy = view.h - touchPad.r * 2.1;
}

canvas.addEventListener("pointerdown", (event) => {
  unlockAudio();
  pointer = { x: event.clientX, y: event.clientY, down: true };
  for (const btn of currentButtons()) {
    if (
      event.clientX >= btn.x && event.clientX <= btn.x + btn.w &&
      event.clientY >= btn.y && event.clientY <= btn.y + btn.h
    ) {
      activateButton(btn.id);
      return;
    }
  }
  if (game.mode === "playing") {
    swipeStart = { x: event.clientX, y: event.clientY };
    swipeDir = null;
    padGeometry();
    const dx = event.clientX - touchPad.cx;
    const dy = event.clientY - touchPad.cy;
    if (Math.hypot(dx, dy) < touchPad.r * 2.4) {
      touchPad.visible = true;
      updatePadDir(dx, dy);
    }
  }
});

canvas.addEventListener("pointermove", (event) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  if (!pointer.down || game.mode !== "playing") return;
  if (touchPad.visible) {
    updatePadDir(event.clientX - touchPad.cx, event.clientY - touchPad.cy);
  } else if (swipeStart) {
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    if (Math.hypot(dx, dy) > 26) {
      swipeDir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
      swipeStart = { x: event.clientX, y: event.clientY };
    }
  }
});

function endPointer() {
  pointer.down = false;
  swipeStart = null;
  swipeDir = null;
  touchPad.activeDx = 0;
  touchPad.activeDy = 0;
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

function updatePadDir(dx, dy) {
  if (Math.hypot(dx, dy) < touchPad.r * 0.35) {
    touchPad.activeDx = 0;
    touchPad.activeDy = 0;
    return;
  }
  if (Math.abs(dx) > Math.abs(dy)) {
    touchPad.activeDx = Math.sign(dx);
    touchPad.activeDy = 0;
  } else {
    touchPad.activeDx = 0;
    touchPad.activeDy = Math.sign(dy);
  }
}

function inputDirection() {
  let dx = 0;
  let dy = 0;
  for (const code of keysDown) {
    const dir = KEY_DIRS[code];
    if (dir) {
      dx += dir[0];
      dy += dir[1];
    }
  }
  if (touchPad.activeDx || touchPad.activeDy) {
    dx = touchPad.activeDx;
    dy = touchPad.activeDy;
  } else if (swipeDir) {
    dx = swipeDir[0];
    dy = swipeDir[1];
  }
  if (dx !== 0 && dy !== 0) {
    // Prefer the axis the keeper is already travelling along.
    if (game.player && game.player.dirX !== 0) dy = 0;
    else dx = 0;
  }
  return { dx: Math.sign(dx), dy: Math.sign(dy) };
}

// --- Movement -----------------------------------------------------------
// The keeper moves continuously but is channelled by the maze: motion
// along a corridor is free, and turning into a side passage gently
// centres the keeper on that corridor first. Walls always win.

const PLAYER_SPEED = 4.6; // cells per second
const PLAYER_RADIUS = 0.3;

function wallBetween(x, y, dir) {
  return hasWall(game.grid, x, y, dir.bit);
}

function movePlayer(dt) {
  const player = game.player;
  const want = inputDirection();
  player.moving = false;
  if (want.dx === 0 && want.dy === 0) return;

  const cellX = Math.floor(player.x);
  const cellY = Math.floor(player.y);
  const centreX = cellX + 0.5;
  const centreY = cellY + 0.5;
  const speed = PLAYER_SPEED * dt;

  if (want.dx !== 0) {
    // Centre vertically before running horizontally.
    const offY = centreY - player.y;
    if (Math.abs(offY) > 0.02) {
      player.y += Math.sign(offY) * Math.min(Math.abs(offY), speed);
      player.moving = true;
    }
    const dir = DIRS.find((d) => d.dx === want.dx && d.dy === 0);
    let nextX = player.x + want.dx * speed;
    if (wallBetween(cellX, cellY, dir)) {
      const limit = want.dx > 0 ? cellX + 1 - PLAYER_RADIUS : cellX + PLAYER_RADIUS;
      nextX = want.dx > 0 ? Math.min(nextX, limit) : Math.max(nextX, limit);
      if (nextX === player.x && Math.abs(player.x - centreX) > 0.4) sfx.bump();
    }
    if (nextX !== player.x) player.moving = true;
    player.x = nextX;
    player.dirX = want.dx;
    player.dirY = 0;
  } else if (want.dy !== 0) {
    const offX = centreX - player.x;
    if (Math.abs(offX) > 0.02) {
      player.x += Math.sign(offX) * Math.min(Math.abs(offX), speed);
      player.moving = true;
    }
    const dir = DIRS.find((d) => d.dy === want.dy && d.dx === 0);
    let nextY = player.y + want.dy * speed;
    if (wallBetween(cellX, cellY, dir)) {
      const limit = want.dy > 0 ? cellY + 1 - PLAYER_RADIUS : cellY + PLAYER_RADIUS;
      nextY = want.dy > 0 ? Math.min(nextY, limit) : Math.max(nextY, limit);
      if (nextY === player.y && Math.abs(player.y - centreY) > 0.4) sfx.bump();
    }
    if (nextY !== player.y) player.moving = true;
    player.y = nextY;
    player.dirX = 0;
    player.dirY = want.dy;
  }

  player.cellX = Math.floor(player.x);
  player.cellY = Math.floor(player.y);
  if (player.moving) {
    player.stepTimer -= dt;
    if (player.stepTimer <= 0) {
      player.stepTimer = 0.24;
      sfx.step();
    }
    markExplored();
  }
}

// --- Sentinels ----------------------------------------------------------

function sentinelTarget(sentinel) {
  const player = game.player;
  const dist = distancesFrom(game.grid, sentinel.cellX, sentinel.cellY);
  const playerDist = dist[player.cellY * game.grid.cols + player.cellX];
  const seesPlayer =
    playerDist >= 0 && playerDist <= 6 && player.invulnerable <= 0;
  sentinel.alert = seesPlayer ? Math.min(1, sentinel.alert + 0.1) : Math.max(0, sentinel.alert - 0.02);
  if (seesPlayer) {
    if (sentinel.warnCooldown <= 0) {
      sentinel.warnCooldown = 1.6;
      sfx.sentinelWarn();
    }
    return { x: player.cellX, y: player.cellY, chase: true };
  }
  // Patrol: head for a far corner of its territory.
  const far = pickFarCells(
    game.grid,
    makeRng((Math.random() * 1e9) >>> 0),
    sentinel.cellX,
    sentinel.cellY,
    1,
    7,
    new Set()
  )[0];
  return far ? { x: far.x, y: far.y, chase: false } : null;
}

function moveSentinels(dt) {
  for (const sentinel of game.sentinels) {
    sentinel.warnCooldown = Math.max(0, sentinel.warnCooldown - dt);
    sentinel.repath -= dt;
    const chasing = sentinel.alert > 0.3;
    if (sentinel.path.length === 0 || sentinel.repath <= 0) {
      sentinel.repath = chasing ? 0.35 : 1.4;
      const target = sentinelTarget(sentinel);
      if (target) {
        const path = findPath(game.grid, sentinel.cellX, sentinel.cellY, target.x, target.y);
        if (path) sentinel.path = path;
      }
    }
    if (sentinel.path.length === 0) continue;
    const next = sentinel.path[0];
    const tx = next.x + 0.5;
    const ty = next.y + 0.5;
    const dx = tx - sentinel.x;
    const dy = ty - sentinel.y;
    const dist = Math.hypot(dx, dy);
    const step = sentinel.speed * (chasing ? 1.18 : 1) * dt;
    if (dist <= step) {
      sentinel.x = tx;
      sentinel.y = ty;
      sentinel.cellX = next.x;
      sentinel.cellY = next.y;
      sentinel.path.shift();
    } else {
      sentinel.x += (dx / dist) * step;
      sentinel.y += (dy / dist) * step;
      sentinel.dirX = Math.sign(dx);
      sentinel.dirY = Math.sign(dy);
      sentinel.cellX = Math.floor(sentinel.x);
      sentinel.cellY = Math.floor(sentinel.y);
    }
  }
}

// --- Pickups, door, damage ----------------------------------------------

function checkPickups() {
  const player = game.player;
  for (const gem of game.gems) {
    if (gem.taken) continue;
    if (Math.hypot(player.x - (gem.x + 0.5), player.y - (gem.y + 0.5)) < 0.55) {
      gem.taken = true;
      game.totalGems++;
      game.gemCombo++;
      game.comboTimer = 2.5;
      const points = SCORE.gem + (game.gemCombo - 1) * 25;
      addScore(points, gem.x + 0.5, gem.y + 0.5, `+${points} 💎`, "#8be9fd");
      burst(gem.x + 0.5, gem.y + 0.5, "#4cc9f0", 14, 2.4);
      sfx.gem(game.gemCombo);
    }
  }
  for (const heart of game.gemHearts) {
    if (heart.taken) continue;
    if (Math.hypot(player.x - (heart.x + 0.5), player.y - (heart.y + 0.5)) < 0.55) {
      heart.taken = true;
      if (game.hearts < game.maxHearts) {
        game.hearts++;
        floater(heart.x + 0.5, heart.y + 0.5, "+1 ❤", "#ff8fa3");
      } else {
        addScore(SCORE.heart, heart.x + 0.5, heart.y + 0.5, `+${SCORE.heart} ❤`, "#ff8fa3");
      }
      burst(heart.x + 0.5, heart.y + 0.5, "#ff4d6d", 16, 2.2);
      sfx.heart();
    }
  }
  const key = game.key;
  if (key && !key.taken) {
    if (Math.hypot(player.x - (key.x + 0.5), player.y - (key.y + 0.5)) < 0.6) {
      key.taken = true;
      game.hasKey = true;
      addScore(SCORE.key, key.x + 0.5, key.y + 0.5, `KEY! +${SCORE.key}`, "#ffd60a");
      burst(key.x + 0.5, key.y + 0.5, "#ffd60a", 26, 3);
      sfx.key();
      announce("You have the golden key — reach the star exit!");
    }
  }
}

function checkDoor() {
  const player = game.player;
  const nearDoor =
    Math.hypot(player.x - (game.door.x + 0.5), player.y - (game.door.y + 0.5)) < 0.62;
  if (nearDoor && game.hasKey && game.doorOpen === 0) {
    sfx.doorOpen();
    burst(game.door.x + 0.5, game.door.y + 0.5, "#ffe66d", 30, 3);
  }
  if (nearDoor && game.hasKey) {
    game.doorOpen = Math.min(1, game.doorOpen + 0.03);
    if (game.doorOpen >= 1) clearLevel();
  } else if (nearDoor && !game.hasKey && game.messageTimer <= 0) {
    announce("Locked! The star door needs the golden key.");
    sfx.bump();
  }
}

function checkSentinelTouch() {
  const player = game.player;
  if (player.invulnerable > 0) return;
  for (const sentinel of game.sentinels) {
    if (Math.hypot(player.x - sentinel.x, player.y - sentinel.y) < 0.52) {
      game.hearts--;
      game.hitsThisLevel++;
      game.shake = 0.45;
      burst(player.x, player.y, "#ff4d6d", 24, 3);
      sfx.hurt();
      if (game.hearts <= 0) {
        finishRun(false);
      } else {
        announce(`Caught! ${game.hearts} ${game.hearts === 1 ? "heart" : "hearts"} left.`);
        player.x = game.start.x + 0.5;
        player.y = game.start.y + 0.5;
        player.cellX = game.start.x;
        player.cellY = game.start.y;
        player.invulnerable = 2.5;
        markExplored();
      }
      return;
    }
  }
}

function clearLevel() {
  const speedBonus =
    game.elapsed < game.parSeconds
      ? Math.floor((game.parSeconds - game.elapsed) * SCORE.parBonusPerSecond)
      : 0;
  const noHitBonus = game.hitsThisLevel === 0 ? SCORE.noHitBonus : 0;
  game.score += SCORE.levelClear + speedBonus + noHitBonus;
  game.tally = {
    levelName: game.levelName,
    elapsed: game.elapsed,
    parSeconds: game.parSeconds,
    gemsTaken: game.gems.filter((gem) => gem.taken).length,
    gemsTotal: game.gems.length,
    clearBonus: SCORE.levelClear,
    speedBonus,
    noHitBonus,
    score: game.score,
  };
  game.mode = "clear";
  sfx.levelClear();
  announce(`${game.levelName} cleared!`);
}

function finishRun(won) {
  game.isBest = game.score > game.best;
  if (game.isBest) {
    game.best = game.score;
    saveBest(game.best);
  }
  game.mode = won ? "victory" : "over";
  if (won) sfx.victory();
  else sfx.gameOver();
  announce(won ? "Starlight restored!" : "The lantern fades.");
}

// --- Update -------------------------------------------------------------

function update(dt) {
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt);
  game.messageTimer = Math.max(0, game.messageTimer - dt);

  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 3.2 * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floaters) {
    f.y -= dt * 0.55;
    f.life -= dt;
  }
  game.floaters = game.floaters.filter((f) => f.life > 0);

  if (game.mode !== "playing") return;
  // Screenshot staging freezes gameplay so the staged state is exact;
  // ambient animation (time, particles, floaters) still runs above.
  if (SHOT) return;
  game.elapsed += dt;
  game.totalElapsed += dt;
  game.comboTimer -= dt;
  if (game.comboTimer <= 0) game.gemCombo = 0;
  game.player.invulnerable = Math.max(0, game.player.invulnerable - dt);

  movePlayer(dt);
  moveSentinels(dt);
  checkPickups();
  checkDoor();
  checkSentinelTouch();
}

// --- Draw ---------------------------------------------------------------

function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBackdrop(g, view, game.theme, game.time, stars);

  g.save();
  if (game.shake > 0) {
    const mag = game.shake * 14;
    g.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  drawFloor(g, game.layout, game.grid, game.theme, game.explored);
  drawStartPad(g, game.layout, game.start, game.time);
  drawGems(g, game.layout, game.gems, game.time);
  drawHearts(g, game.layout, game.gemHearts, game.time);
  drawWalls(g, game.layout, game.grid, game.theme);
  // Door and key draw after the walls so their labels stay readable.
  drawDoor(g, game.layout, game.door, game.hasKey, game.doorOpen, game.time);
  drawKeyItem(g, game.layout, game.key, game.time);
  for (const sentinel of game.sentinels) drawSentinel(g, game.layout, sentinel, game.time);
  drawPlayer(g, game.layout, game.player, game.time);
  drawParticles(g, game.layout, game.particles);
  drawFog(g, view, game.layout, game.player, game.lantern, game.theme, game.explored, game.grid);
  drawFloaters(g, game.layout, game.floaters);
  g.restore();

  if (game.mode !== "title") drawHud(g, view, {
    levelIndex: game.levelIndex,
    levelName: game.levelName,
    score: game.score,
    hasKey: game.hasKey,
    gemsTaken: game.gems.filter((gem) => gem.taken).length,
    gemsTotal: game.gems.length,
    hearts: game.hearts,
    maxHearts: game.maxHearts,
    elapsed: game.elapsed,
    parSeconds: game.parSeconds,
  });
  if (game.mode !== "title") drawMinimap(g, view, game);
  padGeometry();
  drawTouchPad(g, view, touchPad);

  if (game.messageTimer > 0 && game.mode === "playing") {
    const alpha = Math.min(1, game.messageTimer / 0.6);
    g.globalAlpha = alpha;
    g.font = `700 ${Math.min(24, view.w * 0.028)}px system-ui, sans-serif`;
    const tw = g.measureText(game.message).width;
    g.fillStyle = "rgba(8,10,28,0.78)";
    const bw = tw + 36;
    const bx = view.w / 2 - bw / 2;
    const by = view.h - 64;
    g.beginPath();
    g.roundRect(bx, by, bw, 42, 21);
    g.fill();
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(game.message, view.w / 2, by + 22);
    g.globalAlpha = 1;
  }

  if (game.mode === "title") {
    g.fillStyle = "rgba(4,6,18,0.45)";
    g.fillRect(0, 0, view.w, view.h);
    drawTitle(g, view, game.time, game.best);
  } else if (game.mode === "paused") {
    drawPause(g, view);
  } else if (game.mode === "clear") {
    drawLevelClear(g, view, game.tally, game.time);
  } else if (game.mode === "over") {
    drawGameOver(g, view, game);
  } else if (game.mode === "victory") {
    drawVictory(g, view, game, game.time);
  }

  for (const btn of currentButtons()) {
    const hovered =
      pointer.x >= btn.x && pointer.x <= btn.x + btn.w &&
      pointer.y >= btn.y && pointer.y <= btn.y + btn.h;
    drawButton(g, btn, game.time, hovered);
  }
}

// --- Screenshot staging -------------------------------------------------
// ?shot=title|play|door|win stages a real game state for the entry's
// screenshots: the same code paths a player reaches, arranged so the
// cover shots show the maze, the HUD and the goal clearly.

function stageShot(name) {
  if (name === "title") {
    startLevel(0, false);
    game.mode = "title";
    revealAll();
    placePlayerNear(game.key.x, game.key.y, 3);
    game.messageTimer = 0;
    return;
  }
  if (name === "play") {
    startLevel(1, false);
    game.mode = "playing";
    game.score = 1250;
    game.elapsed = 34;
    // Walk the keeper part-way to the key, collecting gems on the way.
    const path = findPath(game.grid, game.start.x, game.start.y, game.key.x, game.key.y) || [];
    const steps = Math.min(path.length - 2, Math.floor(path.length * 0.55));
    for (let i = 0; i < steps; i++) {
      game.player.cellX = path[i].x;
      game.player.cellY = path[i].y;
      markExplored();
    }
    if (steps > 0) {
      game.player.x = path[steps - 1].x + 0.5;
      game.player.y = path[steps - 1].y + 0.5;
      game.player.dirX = 1;
      game.player.dirY = 0;
    }
    let collected = 0;
    for (const gem of game.gems) {
      if (collected >= 3) break;
      gem.taken = true;
      collected++;
    }
    if (game.sentinels[0]) {
      game.sentinels[0].alert = 1;
      const near = openNeighbours(game.grid, game.player.cellX, game.player.cellY)[0];
      if (near) {
        game.sentinels[0].x = near.x + 0.5;
        game.sentinels[0].y = near.y + 0.5;
        game.sentinels[0].cellX = near.x;
        game.sentinels[0].cellY = near.y;
      }
    }
    announce("Find the golden KEY!");
    game.messageTimer = 0;
    return;
  }
  if (name === "door") {
    startLevel(2, false);
    game.mode = "playing";
    game.score = 3475;
    game.elapsed = 63;
    game.hasKey = true;
    if (game.key) game.key.taken = true;
    game.doorOpen = 0.85;
    for (const gem of game.gems.slice(0, 7)) gem.taken = true;
    placePlayerNear(game.door.x, game.door.y, 2);
    // Keep the sentinel in frame but clear of the door label.
    if (game.sentinels[0]) {
      const spot = openNeighbours(game.grid, game.player.cellX, game.player.cellY)
        .find((c) => !(c.x === game.door.x && c.y === game.door.y));
      if (spot) {
        game.sentinels[0].x = spot.x + 0.5;
        game.sentinels[0].y = spot.y + 0.5;
        game.sentinels[0].cellX = spot.x;
        game.sentinels[0].cellY = spot.y;
        game.sentinels[0].alert = 1;
      }
    }
    revealAll();
    announce("Key in hand — reach the EXIT!");
    game.messageTimer = 0;
    return;
  }
  if (name === "win") {
    startLevel(7, false);
    game.elapsed = 158;
    game.score = 9875;
    game.totalElapsed = 612;
    game.totalGems = 74;
    game.hearts = 2;
    game.isBest = true;
    game.hasKey = true;
    if (game.key) game.key.taken = true;
    game.doorOpen = 1;
    placePlayerNear(game.door.x, game.door.y, 1);
    revealAll();
    game.mode = "victory";
  }
}

function revealAll() {
  game.explored.fill(1);
}

function revealAround(cx, cy, radius) {
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x >= 0 && y >= 0 && x < game.grid.cols && y < game.grid.rows) {
        game.explored[y * game.grid.cols + x] = 1;
      }
    }
  }
}

function placePlayerNear(cx, cy, back) {
  const path = findPath(game.grid, game.start.x, game.start.y, cx, cy) || [];
  const at = path[Math.max(0, path.length - 1 - back)] || { x: cx, y: cy };
  game.player.x = at.x + 0.5;
  game.player.y = at.y + 0.5;
  game.player.cellX = at.x;
  game.player.cellY = at.y;
  game.player.dirX = Math.sign(cx - at.x) || 1;
  game.player.dirY = game.player.dirX === 0 ? Math.sign(cy - at.y) : 0;
  markExplored();
}

// --- Boot ---------------------------------------------------------------

resize();
if (SHOT) {
  stageShot(SHOT);
} else {
  startLevel(0, false);
  game.mode = "title";
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
