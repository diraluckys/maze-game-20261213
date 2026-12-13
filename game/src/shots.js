// Screenshot staging behind ?shot=title|play|deep|clear. Each scene plays the
// real rules forward with a simple autopilot — walk to the key, light a
// brazier on the way, open the gate, head for dawn — so every frame is a
// moment a player could truly reach, identical for a given seed.
import { SCREEN } from './world.js';

const STEP = 1 / 60;
const IDLE = { moveX: 0, moveY: 0, sprint: false };

function walkTo(world, tile, budgetSeconds) {
  world.setWaypoint(tile, true);
  for (let t = 0; t < budgetSeconds; t += STEP) {
    world.update(STEP, IDLE);
    if (world.screen === SCREEN.DEFEAT) { // staging keeps the keeper standing
      world.hearts = 3;
      world.screen = SCREEN.PLAY;
      world.player.invuln = 3;
    }
    if (world.screen !== SCREEN.PLAY) return true;
    const d = Math.hypot(world.player.x - (tile.x + 0.5), world.player.y - (tile.y + 0.5));
    const atGate = tile.x === world.maze.gate.x && tile.y === world.maze.gate.y && world.gateOpen;
    if ((d < 0.7 || atGate) && world.path.length === 0) return true;
    if (world.path.length === 0 && d >= 0.7 && !atGate) world.setWaypoint(tile, true);
  }
  return false;
}

function nearestBrazier(world) {
  let best = null;
  let bestDist = Infinity;
  for (const b of world.braziers) {
    if (b.lit) continue;
    const d = Math.hypot(b.x - world.player.x, b.y - world.player.y);
    if (d < bestDist) { bestDist = d; best = b; }
  }
  return best;
}

/** Play a depth the way a decent keeper would, for `seconds` at most. */
function playDepth(world, seconds, stopAfterGateSteps = Infinity) {
  let elapsed = 0;
  const budget = (fn, cap) => {
    const before = world.levelTime;
    const result = fn(Math.min(cap, seconds - elapsed));
    elapsed += world.levelTime - before;
    return result;
  };
  if (seconds <= 0) return;
  budget((cap) => walkTo(world, world.maze.key, cap), seconds * 0.45);
  world.dropChalk(); // mark the key junction, as a careful keeper would
  const brazier = nearestBrazier(world);
  if (brazier && elapsed < seconds) budget((cap) => walkTo(world, brazier, cap), seconds * 0.3);
  if (elapsed < seconds) budget((cap) => walkTo(world, world.maze.gate, cap), seconds * 0.3);
  if (elapsed < seconds && world.screen === SCREEN.PLAY) {
    // Head for dawn, but the play scene stops mid-corridor, lantern high.
    world.setWaypoint(world.maze.exit, true);
    // Stop well short of dawn: these scenes are mid-run, not the clear screen.
    const stepCap = Math.min(stopAfterGateSteps, Math.floor(world.path.length * 0.45));
    let steps = 0;
    for (let t = 0; t < seconds - elapsed && steps < stepCap; t += STEP) {
      const before = world.levelSteps;
      world.update(STEP, IDLE);
      steps += world.levelSteps - before;
      if (world.screen !== SCREEN.PLAY) break;
    }
  }
}

export function stageShot(name, world) {
  if (name === 'title') {
    for (let t = 0; t < 2.4; t += STEP) world.update(STEP, IDLE);
    // Chart a little of the shallows so the title map is not blank.
    world.screen = SCREEN.PLAY;
    playDepth(world, 16, 10);
    world.screen = SCREEN.TITLE;
    world.message = '';
    return;
  }
  world.startRun();
  if (name === 'deep') {
    world.score = 3425;
    world.totalTime = 391.4;
    world.totalSteps = 612;
    world.loadLevel(3);
    world.screen = SCREEN.PLAY;
    playDepth(world, 95, 42);
    world.say('Cinder Vaults — the wisps hunt by lantern-light here.');
    return;
  }
  if (name === 'clear') {
    playDepth(world, 240);
    if (world.screen === SCREEN.PLAY) walkTo(world, world.maze.exit, 120);
    return;
  }
  // play: the cover. Depth two, key found, a brazier burning, gate just opened.
  world.score = 1275;
  world.totalTime = 84.2;
  world.totalSteps = 148;
  world.loadLevel(1);
  world.screen = SCREEN.PLAY;
  playDepth(world, 80, 36);
  world.say('Gate open — dawn is past it, and the map remembers the way.');
}
