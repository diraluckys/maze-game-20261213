// Emberwick boot: canvas, the frame loop, and translating clicks and keys
// into the world's language. The maze is in maze.js, the run in world.js,
// the picture in render.js + hud.js, the noise in audio.js.
import { TILE, VIEW } from './config.js';
import { BUTTONS, drawClear, drawDefeat, drawPause, drawSidebar, drawTitle, drawVictory } from './hud.js';
import { createInput } from './input.js';
import { PLAY_WIDTH, cameraFor, drawScene } from './render.js';
import { stageShot } from './shots.js';
import { SCREEN, World, formatTime } from './world.js';
import { initAudio, isMuted, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') || String(Math.floor(Math.random() * 900000) + 100000);
const shot = params.get('shot');

let world = new World(seed);
let best = loadBest();
let newBest = false;
let camera = cameraFor(world, null);

function loadBest() {
  try {
    const raw = window.localStorage.getItem('emberwick-best');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveBest() {
  if (best && best.score >= world.score) { newBest = false; return; }
  best = { time: world.totalTime, score: world.score, seed: world.seed };
  newBest = true;
  try { window.localStorage.setItem('emberwick-best', JSON.stringify(best)); } catch { /* private mode */ }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const input = createInput(canvas, VIEW);

function inside(button, point) {
  return point.x >= button.x && point.x <= button.x + button.w
    && point.y >= button.y && point.y <= button.y + button.h;
}

function handleClick(point) {
  initAudio();
  if (inside(BUTTONS.muteBtn, point)) { toggleMute(); sfx.click(); return; }
  if (inside(BUTTONS.pauseBtn, point) && (world.screen === SCREEN.PLAY || world.screen === SCREEN.PAUSE)) {
    world.screen = world.screen === SCREEN.PLAY ? SCREEN.PAUSE : SCREEN.PLAY;
    sfx.click();
    return;
  }
  switch (world.screen) {
    case SCREEN.TITLE:
      if (inside(BUTTONS.start, point)) { world.startRun(); sfx.brazier(); }
      break;
    case SCREEN.CLEAR:
      if (inside(BUTTONS.next, point)) { world.nextLevel(); sfx.click(); }
      break;
    case SCREEN.DEFEAT:
      if (inside(BUTTONS.retry, point)) { world.retryLevel(); sfx.click(); }
      break;
    case SCREEN.VICTORY:
      if (inside(BUTTONS.again, point)) {
        world = new World(String(Math.floor(Math.random() * 900000) + 100000));
        world.startRun();
        sfx.click();
      }
      break;
    case SCREEN.PAUSE:
      if (inside(BUTTONS.resume, point)) { world.screen = SCREEN.PLAY; sfx.click(); }
      break;
    case SCREEN.PLAY: {
      if (point.x >= PLAY_WIDTH) break;
      const tile = {
        x: Math.floor(camera.x + point.x / TILE),
        y: Math.floor(camera.y + point.y / TILE),
      };
      if (world.setWaypoint(tile)) sfx.click();
      break;
    }
    default:
      break;
  }
}

function handleKeys(pressed) {
  if (pressed.size) initAudio();
  if (pressed.has('mute')) toggleMute();
  if (pressed.has('pause')) {
    if (world.screen === SCREEN.PLAY) world.screen = SCREEN.PAUSE;
    else if (world.screen === SCREEN.PAUSE) world.screen = SCREEN.PLAY;
  }
  if (pressed.has('chalk')) world.dropChalk();
  if (pressed.has('restart') && (world.screen === SCREEN.PLAY || world.screen === SCREEN.DEFEAT || world.screen === SCREEN.PAUSE)) {
    world.retryLevel();
  }
  if (pressed.has('confirm')) {
    if (world.screen === SCREEN.TITLE) world.startRun();
    else if (world.screen === SCREEN.CLEAR) world.nextLevel();
    else if (world.screen === SCREEN.DEFEAT) world.retryLevel();
    else if (world.screen === SCREEN.PAUSE) world.screen = SCREEN.PLAY;
  }
}

function drainEvents() {
  for (const event of world.events) {
    if (sfx[event]) sfx[event]();
    if (event === 'victory') saveBest();
  }
  world.events.length = 0;
}

function draw(now) {
  const mouse = { x: input.mouseX, y: input.mouseY };
  camera = drawScene(ctx, world, mouse, now);
  drawSidebar(ctx, world, mouse, now, isMuted());
  if (world.screen === SCREEN.TITLE) drawTitle(ctx, world, mouse, best);
  else if (world.screen === SCREEN.PAUSE) drawPause(ctx, mouse);
  else if (world.screen === SCREEN.CLEAR) drawClear(ctx, world, mouse);
  else if (world.screen === SCREEN.VICTORY) drawVictory(ctx, world, mouse, best, newBest);
  else if (world.screen === SCREEN.DEFEAT) drawDefeat(ctx, world, mouse);
}

let last = performance.now();
let statusAt = 0;
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  handleKeys(input.consumePressed());
  if (input.click) { handleClick(input.click); input.click = null; }
  world.update(dt, input);
  drainEvents();
  draw(nowMs / 1000);
  if (nowMs - statusAt > 1500) {
    statusAt = nowMs;
    status.textContent = world.screen === SCREEN.PLAY
      ? `${world.level.name}, time ${formatTime(world.levelTime)}, ${world.levelSteps} steps, score ${world.score}, ${world.hearts} hearts.`
      : `Emberwick, ${world.screen} screen.`;
  }
  requestAnimationFrame(frame);
}

if (shot) {
  stageShot(shot, world);
  world.events.length = 0;
  draw(12.5); // a fixed clock, so flames and glow stage identically
  window.__emberwickReady = true;
} else {
  requestAnimationFrame(frame);
}
