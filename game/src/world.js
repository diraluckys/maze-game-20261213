// The run itself: one wick-keeper, five flooded depths, a lantern that is
// always drinking its oil. Movement is smooth and continuous; the maze, the
// fog, the wisps and every pickup are resolved here, rendering lives elsewhere.
import {
  CHALK_PER_LEVEL, LEVELS, MIN_SIGHT_TILES, OIL_DRAIN, OIL_SPRINT_DRAIN,
  PLAYER_RADIUS, SCORE, SIGHT_TILES, SPRINT_SPEED, START_HEARTS, WALK_SPEED, WISP_SPEED,
} from './config.js';
import { WALL, findPath, generateMaze, tileKey } from './maze.js';
import { makeRng } from './rng.js';

export const SCREEN = { TITLE: 'title', PLAY: 'play', PAUSE: 'pause', CLEAR: 'clear', VICTORY: 'victory', DEFEAT: 'defeat' };

export class World {
  constructor(seed) {
    this.seed = seed;
    this.screen = SCREEN.TITLE;
    this.events = [];       // sound cues for main to play: 'key', 'hurt', …
    this.levelIndex = 0;
    this.score = 0;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.hearts = START_HEARTS;
    this.loadLevel(0);      // a living maze behind the title screen
  }

  get level() { return LEVELS[this.levelIndex]; }
  get sight() { return MIN_SIGHT_TILES + (SIGHT_TILES - MIN_SIGHT_TILES) * (this.oil / 100); }

  startRun() {
    this.levelIndex = 0;
    this.score = 0;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.hearts = START_HEARTS;
    this.loadLevel(0);
    this.screen = SCREEN.PLAY;
    this.say(`${this.level.name} — find the brass key, light the braziers, reach the Dawn Gate.`);
  }

  loadLevel(index) {
    this.levelIndex = index;
    this.maze = generateMaze(this.level, this.seed);
    this.rng = makeRng(`${this.seed}:run:${index}`);
    const { start } = this.maze;
    this.player = { x: start.x + 0.5, y: start.y + 0.5, facing: 1, walkPhase: 0, moving: false, invuln: 0 };
    this.oil = 100;
    this.chalk = CHALK_PER_LEVEL;
    this.hasKey = false;
    this.keyTaken = false;
    this.gateOpen = false;
    this.gateWarnAt = -10;
    this.braziers = this.maze.braziers.map((b) => ({ ...b, lit: false, flare: 0 }));
    this.flasks = this.maze.flasks.map((f) => ({ ...f, taken: false }));
    this.wisps = this.maze.wisps.map((w, i) => ({
      x: w.x + 0.5, y: w.y + 0.5, home: { ...w }, path: [], repath: i * 0.13, phase: this.rng.range(0, 6.28), warnAt: -10,
    }));
    this.explored = new Set();
    this.chalkMarks = [];
    this.particles = [];
    this.floaters = [];
    this.path = [];
    this.levelTime = 0;
    this.levelSteps = 0;
    this.lastTile = tileKey(start.x, start.y);
    this.message = '';
    this.messageUntil = 0;
    this.clock = 0;
    this.reveal();
  }

  say(text, seconds = 4.5) {
    this.message = text;
    this.messageUntil = this.clock + seconds;
  }

  isSolidTile(x, y) {
    const { grid, cols, rows, gate } = this.maze;
    if (x < 0 || y < 0 || x >= cols || y >= rows) return true;
    if (grid[y * cols + x] === WALL) return true;
    return !this.gateOpen && x === gate.x && y === gate.y;
  }

  blockedSet() {
    return this.gateOpen ? null : new Set([tileKey(this.maze.gate.x, this.maze.gate.y)]);
  }

  /** The map fills as you go: everything the lantern has touched stays drawn. */
  reveal() {
    const { cols, rows } = this.maze;
    const light = (cx, cy, radius) => {
      const r = Math.ceil(radius);
      for (let y = Math.max(0, Math.floor(cy) - r); y <= Math.min(rows - 1, Math.floor(cy) + r); y += 1) {
        for (let x = Math.max(0, Math.floor(cx) - r); x <= Math.min(cols - 1, Math.floor(cx) + r); x += 1) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius + 0.4) this.explored.add(tileKey(x, y));
        }
      }
    };
    light(this.player.x, this.player.y, this.sight);
    for (const b of this.braziers) if (b.lit) light(b.x + 0.5, b.y + 0.5, 3.1);
  }

  exploredRatio() {
    const { cols, rows } = this.maze;
    return this.explored.size / (cols * rows);
  }

  /** Click-to-walk: route over corridors already mapped (or anywhere, for the shot autopilot). */
  setWaypoint(tile, anywhere = false) {
    const { grid, cols, rows } = this.maze;
    const from = { x: Math.floor(this.player.x), y: Math.floor(this.player.y) };
    let target = tile;
    if (!anywhere && !this.explored.has(tileKey(tile.x, tile.y))) {
      let bestDist = Infinity;
      for (const key of this.explored) {
        const x = key % 4096; const y = Math.floor(key / 4096);
        if (this.isSolidTile(x, y)) continue;
        const d = Math.hypot(x - tile.x, y - tile.y);
        if (d < bestDist) { bestDist = d; target = { x, y }; }
      }
    }
    // Clicking the locked gate itself walks you up to it, key or no key:
    // try each open neighbour, since only one side is reachable while locked.
    let candidates = [target];
    if (this.isSolidTile(target.x, target.y)) {
      const { gate } = this.maze;
      if (target.x !== gate.x || target.y !== gate.y) return false;
      candidates = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ x: gate.x + dx, y: gate.y + dy }))
        .filter((p) => !this.isSolidTile(p.x, p.y))
        .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
      if (!candidates.length) return false;
    }
    for (const candidate of candidates) {
      let blocked = this.blockedSet();
      if (!anywhere) {
        blocked = new Set(blocked || []);
        for (let y = 0; y < rows; y += 1) {
          for (let x = 0; x < cols; x += 1) {
            if (!this.explored.has(tileKey(x, y))) blocked.add(tileKey(x, y));
          }
        }
        blocked.delete(tileKey(from.x, from.y));
        blocked.delete(tileKey(candidate.x, candidate.y));
      }
      const path = findPath(grid, cols, rows, from, candidate, blocked);
      if (path && path.length >= 2) {
        this.path = path.slice(1);
        this.waypoint = candidate;
        return true;
      }
      if (path && candidate.x === from.x && candidate.y === from.y) return true; // already there
    }
    return false;
  }

  dropChalk() {
    if (this.screen !== SCREEN.PLAY || this.chalk <= 0) return;
    const x = Math.floor(this.player.x); const y = Math.floor(this.player.y);
    if (this.chalkMarks.some((m) => m.x === x && m.y === y)) return;
    this.chalk -= 1;
    this.chalkMarks.push({ x, y, angle: this.rng.range(0, 6.28) });
    this.events.push('chalk');
    this.say(`Chalk mark left. ${this.chalk} sticks remain.`, 2);
  }

  burst(x, y, colour, count = 16, speed = 2.2) {
    for (let i = 0; i < count; i += 1) {
      const a = this.rng.range(0, Math.PI * 2);
      const v = this.rng.range(0.3, 1) * speed;
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
        life: this.rng.range(0.35, 0.9), age: 0, colour, size: this.rng.range(0.03, 0.09),
      });
    }
  }

  floatText(x, y, text, colour = '#ffe9a8') {
    this.floaters.push({ x, y, text, colour, age: 0 });
  }

  circleHitsStone(x, y) {
    const r = PLAYER_RADIUS;
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty += 1) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx += 1) {
        if (!this.isSolidTile(tx, ty)) continue;
        const nearX = Math.max(tx, Math.min(x, tx + 1));
        const nearY = Math.max(ty, Math.min(y, ty + 1));
        if (Math.hypot(x - nearX, y - nearY) < r) return true;
      }
    }
    return false;
  }

  movePlayer(dt, input) {
    let mx = input.moveX; let my = input.moveY;
    if (mx !== 0 || my !== 0) {
      this.path = []; // hands on the keys override the waypoint
    } else if (this.path.length) {
      const next = this.path[0];
      const dx = next.x + 0.5 - this.player.x;
      const dy = next.y + 0.5 - this.player.y;
      if (Math.hypot(dx, dy) < 0.09) this.path.shift();
      else { mx = dx; my = dy; }
    }
    const length = Math.hypot(mx, my);
    this.player.moving = length > 0.01;
    if (!this.player.moving) return;
    mx /= length; my /= length;
    const sprinting = input.sprint && this.oil > 0;
    let speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
    if (this.oil <= 0) speed *= 0.72;
    const nx = this.player.x + mx * speed * dt;
    if (!this.circleHitsStone(nx, this.player.y)) this.player.x = nx;
    const ny = this.player.y + my * speed * dt;
    if (!this.circleHitsStone(this.player.x, ny)) this.player.y = ny;
    if (Math.abs(mx) > 0.1) this.player.facing = mx > 0 ? 1 : -1;
    this.player.walkPhase += dt * (sprinting ? 13 : 9.5);
    this.oil = Math.max(0, this.oil - (sprinting ? OIL_SPRINT_DRAIN : OIL_DRAIN) * dt);
    const tile = tileKey(Math.floor(this.player.x), Math.floor(this.player.y));
    if (tile !== this.lastTile) {
      this.lastTile = tile;
      this.levelSteps += 1;
      this.totalSteps += 1;
      if (this.levelSteps % 2 === 0) this.events.push('step');
    }
  }

  updateWisps(dt) {
    const { grid, cols, rows } = this.maze;
    for (const wisp of this.wisps) {
      wisp.phase += dt * 3.1;
      const distToPlayer = Math.hypot(wisp.x - this.player.x, wisp.y - this.player.y);
      wisp.repath -= dt;
      if (wisp.repath <= 0) {
        wisp.repath = 0.45;
        const from = { x: Math.floor(wisp.x), y: Math.floor(wisp.y) };
        let target;
        if (distToPlayer < 7.5) {
          target = { x: Math.floor(this.player.x), y: Math.floor(this.player.y) };
          if (distToPlayer < 5 && this.clock - wisp.warnAt > 4) {
            wisp.warnAt = this.clock;
            this.events.push('wispNear');
          }
        } else {
          target = {
            x: Math.max(1, Math.min(cols - 2, wisp.home.x + this.rng.int(-5, 5))),
            y: Math.max(1, Math.min(rows - 2, wisp.home.y + this.rng.int(-5, 5))),
          };
          if (this.isSolidTile(target.x, target.y)) target = wisp.home;
        }
        const path = findPath(grid, cols, rows, from, target, this.blockedSet());
        if (path && path.length > 1) wisp.path = path.slice(1);
      }
      if (wisp.path.length) {
        const next = wisp.path[0];
        const dx = next.x + 0.5 - wisp.x;
        const dy = next.y + 0.5 - wisp.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.08) wisp.path.shift();
        else {
          const speed = WISP_SPEED * (distToPlayer < 7.5 ? 1 : 0.55);
          wisp.x += (dx / d) * speed * dt;
          wisp.y += (dy / d) * speed * dt;
        }
      }
      if (distToPlayer < 0.55 && this.player.invuln <= 0 && this.screen === SCREEN.PLAY) {
        this.hearts -= 1;
        this.levelTime += SCORE.wispPenaltySeconds;
        this.totalTime += SCORE.wispPenaltySeconds;
        this.player.invuln = 2;
        const away = Math.atan2(this.player.y - wisp.y, this.player.x - wisp.x);
        const kx = this.player.x + Math.cos(away) * 0.8;
        const ky = this.player.y + Math.sin(away) * 0.8;
        if (!this.circleHitsStone(kx, ky)) { this.player.x = kx; this.player.y = ky; }
        this.burst(this.player.x, this.player.y, '#7fe7d2', 22, 3);
        this.floatText(this.player.x, this.player.y - 0.7, `-${1} heart · +${SCORE.wispPenaltySeconds}s`, '#ff6b5e');
        this.events.push('hurt');
        wisp.x = wisp.home.x + 0.5; wisp.y = wisp.home.y + 0.5; wisp.path = [];
        if (this.hearts <= 0) {
          this.screen = SCREEN.DEFEAT;
          this.events.push('defeat');
        } else {
          this.say('A wisp snuffed at your flame! It costs a heart and five seconds.');
        }
      }
    }
  }

  updatePickups() {
    const p = this.player;
    const near = (x, y, r) => Math.hypot(p.x - (x + 0.5), p.y - (y + 0.5)) < r;
    if (!this.keyTaken && near(this.maze.key.x, this.maze.key.y, 0.75)) {
      this.keyTaken = true;
      this.hasKey = true;
      this.score += SCORE.key;
      this.burst(p.x, p.y, '#e8b64c', 20);
      this.floatText(p.x, p.y - 0.8, 'Brass key! +100');
      this.say('Brass key in hand. The locked gate will open for you now.');
      this.events.push('key');
    }
    const { gate } = this.maze;
    if (!this.gateOpen && near(gate.x, gate.y, 1.35)) {
      if (this.hasKey) {
        this.gateOpen = true;
        this.hasKey = false;
        this.burst(gate.x + 0.5, gate.y + 0.5, '#e8b64c', 26, 2.6);
        this.floatText(gate.x + 0.5, gate.y - 0.2, 'Gate opened');
        this.say('The brass gate grinds open. Dawn is past it.');
        this.events.push('gateOpen');
      } else if (this.clock - this.gateWarnAt > 3) {
        this.gateWarnAt = this.clock;
        this.say('Locked. A brass key glints somewhere in the side passages — check your map.');
        this.events.push('gateLocked');
      }
    }
    for (const b of this.braziers) {
      if (!b.lit && near(b.x, b.y, 0.95)) {
        b.lit = true;
        b.flare = 1;
        this.score += SCORE.brazier;
        this.oil = Math.min(100, this.oil + 18);
        this.burst(b.x + 0.5, b.y + 0.5, '#ffb347', 30, 2.8);
        const lit = this.braziers.filter((x) => x.lit).length;
        this.floatText(b.x + 0.5, b.y - 0.3, `Brazier lit ${lit}/${this.braziers.length} · +150`);
        this.say(lit === this.braziers.length
          ? 'Every brazier burns. The whole depth remembers your light.'
          : 'Brazier lit — its light stays on your map, and your oil breathes easier.');
        this.events.push('brazier');
      }
    }
    for (const f of this.flasks) {
      if (!f.taken && near(f.x, f.y, 0.7)) {
        f.taken = true;
        this.oil = Math.min(100, this.oil + 38);
        this.score += SCORE.flask;
        this.burst(p.x, p.y, '#ffb347', 12, 1.6);
        this.floatText(p.x, p.y - 0.8, 'Oil +38');
        this.events.push('flask');
      }
    }
    if (near(this.maze.exit.x, this.maze.exit.y, 0.62) && this.screen === SCREEN.PLAY) {
      this.finishLevel();
    }
  }

  finishLevel() {
    const parBonus = Math.max(0, Math.round(this.level.par - this.levelTime)) * SCORE.parSecond;
    const chalkBonus = this.chalk * SCORE.chalkSaved;
    const gained = SCORE.levelClear + parBonus + chalkBonus;
    this.score += gained;
    this.lastClear = {
      levelName: this.level.name,
      time: this.levelTime,
      steps: this.levelSteps,
      braziers: this.braziers.filter((b) => b.lit).length,
      braziersTotal: this.braziers.length,
      parBonus, chalkBonus, gained,
      explored: this.exploredRatio(),
    };
    this.burst(this.player.x, this.player.y, '#ffe9a8', 60, 3.6);
    if (this.levelIndex >= LEVELS.length - 1) {
      this.screen = SCREEN.VICTORY;
      this.events.push('victory');
    } else {
      this.screen = SCREEN.CLEAR;
      this.events.push('clear');
    }
  }

  nextLevel() {
    if (this.levelIndex >= LEVELS.length - 1) return;
    this.hearts = Math.min(START_HEARTS, this.hearts + 1);
    this.loadLevel(this.levelIndex + 1);
    this.screen = SCREEN.PLAY;
    this.say(`${this.level.name} — deeper, darker, and the wisps are bolder.`);
  }

  retryLevel() {
    this.hearts = START_HEARTS;
    this.loadLevel(this.levelIndex);
    this.screen = SCREEN.PLAY;
    this.say('Again, wick-keeper. The maze remembers nothing; your map starts blank.');
  }

  update(dt, input) {
    this.clock += dt;
    for (const particle of this.particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy -= dt * 1.4;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const floater of this.floaters) floater.age += dt;
    this.floaters = this.floaters.filter((f) => f.age < 1.8);
    for (const b of this.braziers) b.flare = Math.max(0, b.flare - dt * 0.8);
    if (this.screen !== SCREEN.PLAY) return;

    this.levelTime += dt;
    this.totalTime += dt;
    this.player.invuln = Math.max(0, this.player.invuln - dt);
    this.movePlayer(dt, input);
    this.updateWisps(dt);
    if (this.screen === SCREEN.PLAY) this.updatePickups();
    this.reveal();
    // Ambient embers drift up through the lantern light.
    if (this.rng.chance(dt * 7)) {
      this.particles.push({
        x: this.player.x + this.rng.range(-2.4, 2.4),
        y: this.player.y + this.rng.range(-1.6, 1.6),
        vx: this.rng.range(-0.08, 0.08), vy: this.rng.range(-0.32, -0.14),
        life: this.rng.range(1.2, 2.4), age: 0, colour: '#ffb347', size: this.rng.range(0.02, 0.045),
      });
    }
  }
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
