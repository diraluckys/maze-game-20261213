// Drawing the flooded dark: stone tiles with moss and puddles, raised walls,
// a lantern that pushes the fog back, and everything that glows in it.
import { PALETTE, TILE, VIEW } from './config.js';
import { WALL, tileKey } from './maze.js';
import { tileHash } from './rng.js';

export const PLAY_WIDTH = 992; // the sidebar (map + HUD) owns the rest

/** Camera in tile coordinates, centred on the keeper, eased toward the mouse. */
export function cameraFor(world, mouse) {
  const viewTilesX = PLAY_WIDTH / TILE;
  const viewTilesY = VIEW.height / TILE;
  const leanX = mouse ? (mouse.x / VIEW.width - 0.39) * 1.1 : 0;
  const leanY = mouse ? (mouse.y / VIEW.height - 0.5) * 0.8 : 0;
  let x = world.player.x - viewTilesX / 2 + leanX;
  let y = world.player.y - viewTilesY / 2 + leanY;
  const { cols, rows } = world.maze;
  x = cols <= viewTilesX ? (cols - viewTilesX) / 2 : Math.max(-0.6, Math.min(cols - viewTilesX + 0.6, x));
  y = rows <= viewTilesY ? (rows - viewTilesY) / 2 : Math.max(-0.6, Math.min(rows - viewTilesY + 0.6, y));
  return { x, y };
}

function drawFloorTile(ctx, sx, sy, tx, ty, lit) {
  ctx.fillStyle = (tx + ty) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.strokeStyle = 'rgba(8,14,20,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
  const h = tileHash(tx, ty);
  if (h < 0.16) { // a still puddle catching the lantern
    ctx.fillStyle = `rgba(127,199,231,${0.10 + lit * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(sx + TILE * (0.3 + h), sy + TILE * 0.62, TILE * 0.30, TILE * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (h < 0.34) { // moss creeping from a corner
    ctx.fillStyle = 'rgba(63,125,90,0.5)';
    for (let i = 0; i < 4; i += 1) {
      const mx = sx + tileHash(tx, ty, i + 3) * TILE;
      const my = sy + tileHash(tx, ty, i + 9) * TILE;
      ctx.beginPath();
      ctx.arc(mx, my, 2.4 + tileHash(tx, ty, i + 20) * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (h > 0.9) { // a crack
    ctx.strokeStyle = 'rgba(6,10,15,0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    let px = sx + TILE * 0.2; let py = sy + TILE * 0.15;
    ctx.moveTo(px, py);
    for (let i = 0; i < 3; i += 1) {
      px += TILE * (0.16 + tileHash(tx, ty, i + 40) * 0.14);
      py += TILE * (0.18 + tileHash(tx, ty, i + 50) * 0.14);
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

function drawWallTile(ctx, sx, sy, tx, ty, world) {
  const belowOpen = !world.isSolidTile(tx, ty + 1) || world.maze.grid[(ty + 1) * world.maze.cols + tx] !== WALL;
  const grad = ctx.createLinearGradient(sx, sy, sx, sy + TILE);
  grad.addColorStop(0, PALETTE.wallTopLit);
  grad.addColorStop(0.55, PALETTE.wallTop);
  grad.addColorStop(1, PALETTE.wallFace);
  ctx.fillStyle = grad;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(sx, sy, TILE, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(sx, sy + TILE - 4, TILE, 4);
  ctx.strokeStyle = 'rgba(10,16,22,0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
  // Brick seams, offset per row like real stonework.
  ctx.strokeStyle = 'rgba(16,24,32,0.5)';
  ctx.beginPath();
  ctx.moveTo(sx, sy + TILE * 0.5);
  ctx.lineTo(sx + TILE, sy + TILE * 0.5);
  const seam = sx + TILE * ((ty % 2 === 0) ? 0.34 : 0.68);
  ctx.moveTo(seam, sy); ctx.lineTo(seam, sy + TILE * 0.5);
  ctx.moveTo(sx + TILE - (seam - sx), sy + TILE * 0.5);
  ctx.lineTo(sx + TILE - (seam - sx), sy + TILE);
  ctx.stroke();
  if (tileHash(tx, ty, 77) < 0.3) {
    ctx.fillStyle = 'rgba(63,125,90,0.55)';
    ctx.beginPath();
    ctx.ellipse(sx + TILE * tileHash(tx, ty, 78), sy + 5, TILE * 0.22, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (belowOpen) { // shadow the wall throws on the corridor beneath it
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.fillRect(sx, sy + TILE, TILE, 9);
  }
}

function glow(ctx, x, y, radius, colour, alpha) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, colour);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFlame(ctx, x, y, size, time, seedPhase, core = '#ffe9a8', outer = '#ff7a2f') {
  const flicker = 1 + Math.sin(time * 11 + seedPhase) * 0.13 + Math.sin(time * 23 + seedPhase * 2) * 0.07;
  const sway = Math.sin(time * 6 + seedPhase) * size * 0.08;
  for (const [scale, colour] of [[1, outer], [0.62, '#ffb347'], [0.34, core]]) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    const w = size * 0.42 * scale;
    const h = size * flicker * scale;
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 0.7, y - h * 0.55, x + sway * scale, y - h);
    ctx.quadraticCurveTo(x + w * 0.7, y - h * 0.55, x + w, y);
    ctx.quadraticCurveTo(x, y + size * 0.14 * scale, x - w, y);
    ctx.fill();
  }
}

function drawBrazier(ctx, sx, sy, brazier, time) {
  const cx = sx + TILE / 2; const cy = sy + TILE / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 13, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c22';
  ctx.fillRect(cx - 3, cy + 4, 6, 11);
  ctx.fillStyle = brazier.lit ? '#8a5a33' : '#4c4238';
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy - 2); ctx.lineTo(cx + 16, cy - 2); ctx.lineTo(cx + 9, cy + 8); ctx.lineTo(cx - 9, cy + 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = brazier.lit ? '#ffb347' : '#241d18';
  ctx.beginPath(); ctx.ellipse(cx, cy - 3, 15, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  if (brazier.lit) drawFlame(ctx, cx, cy - 4, 26 + brazier.flare * 22, time, brazier.x * 1.7 + brazier.y);
}

function drawGate(ctx, sx, sy, world, time) {
  const { gate } = world.maze;
  const open = world.gateOpen;
  ctx.fillStyle = open ? '#24384a' : '#17110b';
  ctx.fillRect(sx + 2, sy + 1, TILE - 4, TILE - 2);
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 3;
  ctx.strokeRect(sx + 3, sy + 2, TILE - 6, TILE - 4);
  const slide = open ? TILE * 0.78 : 0;
  ctx.strokeStyle = open ? 'rgba(232,182,76,0.35)' : '#c99b45';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i += 1) {
    const bx = sx + 9 + i * 9.5;
    if (bx + slide > sx + TILE - 4) continue;
    ctx.beginPath();
    ctx.moveTo(bx + slide, sy + 4);
    ctx.lineTo(bx + slide, sy + TILE - 4);
    ctx.stroke();
  }
  if (!open) {
    const cx = sx + TILE / 2; const cy = sy + TILE / 2;
    glow(ctx, cx, cy, 30 + Math.sin(time * 3) * 4, 'rgba(232,182,76,0.55)', 0.5);
    ctx.fillStyle = PALETTE.brass;
    ctx.beginPath(); ctx.arc(cx, cy - 3, 8, Math.PI, 0); ctx.lineWidth = 4; ctx.strokeStyle = PALETTE.brass; ctx.stroke();
    ctx.fillRect(cx - 9, cy - 3, 18, 15);
    ctx.fillStyle = '#17110b';
    ctx.beginPath(); ctx.arc(cx, cy + 3, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 1.6, cy + 3, 3.2, 6);
  }
  void gate;
}

function drawDawnGate(ctx, sx, sy, time) {
  const cx = sx + TILE / 2;
  glow(ctx, cx, sy + TILE / 2, TILE * 1.9 + Math.sin(time * 2.2) * 7, 'rgba(255,233,168,0.8)', 0.75);
  // Sun disc and rays behind the arch.
  ctx.save();
  ctx.translate(cx, sy + TILE * 0.52);
  ctx.rotate(time * 0.12);
  ctx.fillStyle = 'rgba(255,214,110,0.85)';
  for (let i = 0; i < 8; i += 1) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(10, -3.4); ctx.lineTo(21, 0); ctx.lineTo(10, 3.4);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(cx, sy + TILE * 0.52, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.dawn;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sx + 5, sy + TILE - 2);
  ctx.lineTo(sx + 5, sy + TILE * 0.42);
  ctx.quadraticCurveTo(cx, sy - 8, sx + TILE - 5, sy + TILE * 0.42);
  ctx.lineTo(sx + TILE - 5, sy + TILE - 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.dawn;
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('DAWN GATE', cx, sy + TILE + 12);
}

function drawKey(ctx, sx, sy, time) {
  const cx = sx + TILE / 2;
  const cy = sy + TILE / 2 + Math.sin(time * 2.6) * 3.5;
  glow(ctx, cx, cy, 34, 'rgba(232,182,76,0.7)', 0.65);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.5 + Math.sin(time * 2) * 0.1);
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.arc(-9, 0, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(16, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(11, 7); ctx.moveTo(16, 0); ctx.lineTo(16, 9); ctx.stroke();
  ctx.restore();
}

function drawFlask(ctx, sx, sy, time) {
  const cx = sx + TILE / 2;
  const cy = sy + TILE / 2 + Math.sin(time * 3 + sx) * 1.6;
  glow(ctx, cx, cy, 24, 'rgba(255,179,71,0.55)', 0.5);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 12, 9, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(cx - 3, cy - 14, 6, 6);
  ctx.fillStyle = '#b06a2c';
  ctx.beginPath();
  ctx.moveTo(cx - 3.5, cy - 8);
  ctx.quadraticCurveTo(cx - 10, cy - 2, cx - 9, cy + 6);
  ctx.quadraticCurveTo(cx - 8, cy + 12, cx, cy + 12);
  ctx.quadraticCurveTo(cx + 8, cy + 12, cx + 9, cy + 6);
  ctx.quadraticCurveTo(cx + 10, cy - 2, cx + 3.5, cy - 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,220,150,0.85)';
  ctx.fillRect(cx - 5.5, cy + 1, 3, 8);
}

function drawWisp(ctx, x, y, wisp, time) {
  const bob = Math.sin(wisp.phase) * 3;
  glow(ctx, x, y + bob, 42, 'rgba(127,231,210,0.6)', 0.55);
  ctx.save();
  ctx.translate(x, y + bob);
  const sway = Math.sin(time * 5 + wisp.phase) * 2.4;
  const grad = ctx.createLinearGradient(0, -18, 0, 16);
  grad.addColorStop(0, 'rgba(190,255,242,0.95)');
  grad.addColorStop(1, 'rgba(64,190,170,0.15)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-11, 12);
  ctx.quadraticCurveTo(-14, -8, sway, -19);
  ctx.quadraticCurveTo(14, -8, 11, 12);
  ctx.quadraticCurveTo(6, 6, 3, 14);
  ctx.quadraticCurveTo(0, 7, -3, 14);
  ctx.quadraticCurveTo(-6, 6, -11, 12);
  ctx.fill();
  ctx.fillStyle = '#06231e';
  ctx.beginPath(); ctx.arc(-4.4, -5, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(4.4, -5, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 2.5, 2.6, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawKeeper(ctx, x, y, world, time) {
  const p = world.player;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 2.6 : Math.sin(time * 2.2) * 0.8;
  const blink = p.invuln > 0 && Math.floor(time * 14) % 2 === 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = blink ? 0.35 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(0, 16, 13, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.scale(p.facing, 1);
  // Cloak
  const cloakGrad = ctx.createLinearGradient(0, -20, 0, 16);
  cloakGrad.addColorStop(0, '#7a3b4f');
  cloakGrad.addColorStop(1, '#4c2434');
  ctx.fillStyle = cloakGrad;
  ctx.beginPath();
  ctx.moveTo(0, -21 - bob);
  ctx.quadraticCurveTo(13, -16 - bob, 12, 2);
  ctx.quadraticCurveTo(13, 12, 9, 15);
  ctx.lineTo(-9, 15);
  ctx.quadraticCurveTo(-13, 10, -12, 0);
  ctx.quadraticCurveTo(-13, -16 - bob, 0, -21 - bob);
  ctx.fill();
  // Hood opening and face
  ctx.fillStyle = '#2c1620';
  ctx.beginPath(); ctx.ellipse(2.5, -12 - bob, 8, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.ellipse(4, -11 - bob, 5.6, 6.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241318';
  ctx.beginPath(); ctx.arc(6.4, -12 - bob, 1.25, 0, Math.PI * 2); ctx.fill();
  // Scarf
  ctx.fillStyle = '#e8b64c';
  ctx.fillRect(-6, -5 - bob, 15, 4.4);
  const scarfWave = Math.sin(p.walkPhase * 0.7 + time * 3) * 2.2;
  ctx.beginPath();
  ctx.moveTo(-6, -3 - bob);
  ctx.quadraticCurveTo(-15, 1 + scarfWave, -17, 8 + scarfWave);
  ctx.lineTo(-11, 9 + scarfWave);
  ctx.quadraticCurveTo(-9, 2, -4, 1 - bob);
  ctx.fill();
  // Arm + swinging lantern
  const swing = Math.sin(p.walkPhase) * (p.moving ? 0.34 : 0.1);
  const handX = 11; const handY = 1 - bob;
  const lx = handX + Math.sin(swing) * 13;
  const ly = handY + Math.cos(swing) * 13;
  ctx.strokeStyle = '#5c2b3d';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(6, -2 - bob); ctx.lineTo(handX, handY); ctx.stroke();
  ctx.strokeStyle = '#c99b45';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(handX, handY); ctx.lineTo(lx, ly - 7); ctx.stroke();
  glow(ctx, lx, ly, 52, 'rgba(255,179,71,0.75)', 0.8);
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(lx - 6.5, ly - 8, 13, 16);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(lx - 4.5, ly - 5.5, 9, 11);
  drawFlame(ctx, lx, ly + 4.5, 10.5, time, 1.3);
  ctx.strokeStyle = '#c99b45';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(lx - 6.5, ly - 8, 13, 16);
  ctx.restore();
}

/** The whole maze view (left of the sidebar), fog and all. */
export function drawScene(ctx, world, mouse, time) {
  const cam = cameraFor(world, mouse);
  const toScreen = (wx, wy) => [(wx - cam.x) * TILE, (wy - cam.y) * TILE];
  const { grid, cols, rows } = world.maze;

  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#0a1420');
  bg.addColorStop(1, '#060b12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, PLAY_WIDTH, VIEW.height);

  const x0 = Math.max(0, Math.floor(cam.x) - 1);
  const x1 = Math.min(cols - 1, Math.ceil(cam.x + PLAY_WIDTH / TILE) + 1);
  const y0 = Math.max(0, Math.floor(cam.y) - 1);
  const y1 = Math.min(rows - 1, Math.ceil(cam.y + VIEW.height / TILE) + 1);
  const sight = world.sight;

  for (let ty = y0; ty <= y1; ty += 1) {
    for (let tx = x0; tx <= x1; tx += 1) {
      const [sx, sy] = toScreen(tx, ty);
      const explored = world.explored.has(tileKey(tx, ty));
      if (!explored) {
        ctx.fillStyle = '#05080e';
        ctx.fillRect(sx, sy, TILE, TILE);
        if (tileHash(tx, ty, 5) < 0.2) {
          ctx.fillStyle = 'rgba(70,100,130,0.10)';
          ctx.fillRect(sx + TILE * tileHash(tx, ty, 6), sy + TILE * tileHash(tx, ty, 7), 3, 3);
        }
        continue;
      }
      const dist = Math.hypot(tx + 0.5 - world.player.x, ty + 0.5 - world.player.y);
      const lit = Math.max(0, 1 - dist / (sight + 1.5));
      if (grid[ty * cols + tx] === WALL) drawWallTile(ctx, sx, sy, tx, ty, world);
      else drawFloorTile(ctx, sx, sy, tx, ty, lit);
      if (dist > sight) { // remembered, not seen: cool and dim
        ctx.fillStyle = 'rgba(10,18,34,0.34)';
        ctx.fillRect(sx, sy, TILE, TILE);
      }
    }
  }

  const seen = (x, y) => world.explored.has(tileKey(x, y));
  // Chalk marks the keeper left behind.
  for (const mark of world.chalkMarks) {
    if (!seen(mark.x, mark.y)) continue;
    const [sx, sy] = toScreen(mark.x, mark.y);
    ctx.save();
    ctx.translate(sx + TILE / 2, sy + TILE / 2);
    ctx.rotate(mark.angle);
    ctx.strokeStyle = 'rgba(242,227,194,0.9)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, 0); ctx.lineTo(9, 0);
    ctx.moveTo(3, -6); ctx.lineTo(10, 0); ctx.lineTo(3, 6);
    ctx.stroke();
    ctx.restore();
  }
  for (const flask of world.flasks) {
    if (flask.taken || !seen(flask.x, flask.y)) continue;
    const [sx, sy] = toScreen(flask.x, flask.y);
    drawFlask(ctx, sx, sy, time);
  }
  for (const brazier of world.braziers) {
    if (!seen(brazier.x, brazier.y)) continue;
    const [sx, sy] = toScreen(brazier.x, brazier.y);
    drawBrazier(ctx, sx, sy, brazier, time);
  }
  if (seen(world.maze.gate.x, world.maze.gate.y)) {
    const [sx, sy] = toScreen(world.maze.gate.x, world.maze.gate.y);
    drawGate(ctx, sx, sy, world, time);
  }
  if (!world.keyTaken && seen(world.maze.key.x, world.maze.key.y)) {
    const [sx, sy] = toScreen(world.maze.key.x, world.maze.key.y);
    drawKey(ctx, sx, sy, time);
  }
  if (seen(world.maze.exit.x, world.maze.exit.y)) {
    const [sx, sy] = toScreen(world.maze.exit.x, world.maze.exit.y);
    drawDawnGate(ctx, sx, sy, time);
  }

  // Waypoint route dots.
  if (world.path.length) {
    ctx.fillStyle = 'rgba(255,233,168,0.75)';
    for (const step of world.path) {
      if (!seen(step.x, step.y)) continue;
      const [sx, sy] = toScreen(step.x + 0.5, step.y + 0.5);
      ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
    }
    const [wx, wy] = toScreen(world.waypoint.x + 0.5, world.waypoint.y + 0.5);
    ctx.strokeStyle = PALETTE.dawn;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(wx, wy, 9 + Math.sin(time * 5) * 2, 0, Math.PI * 2); ctx.stroke();
  }

  for (const wisp of world.wisps) {
    if (!seen(Math.floor(wisp.x), Math.floor(wisp.y))) continue;
    const [sx, sy] = toScreen(wisp.x, wisp.y);
    drawWisp(ctx, sx, sy, wisp, time);
  }
  const [px, py] = toScreen(world.player.x, world.player.y);
  drawKeeper(ctx, px, py, world, time);

  for (const particle of world.particles) {
    const [sx, sy] = toScreen(particle.x, particle.y);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - particle.age / particle.life);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(sx, sy, particle.size * TILE, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Lantern light: warm pool around the keeper, darkness beyond the oil's reach.
  const radius = sight * TILE;
  const darkness = ctx.createRadialGradient(px, py, radius * 0.35, px, py, radius * 1.25);
  darkness.addColorStop(0, 'rgba(6,8,16,0)');
  darkness.addColorStop(0.72, 'rgba(6,8,16,0.10)');
  darkness.addColorStop(1, 'rgba(4,6,12,0.52)');
  ctx.fillStyle = darkness;
  ctx.fillRect(0, 0, PLAY_WIDTH, VIEW.height);
  glow(ctx, px, py, radius * 0.85, 'rgba(255,170,70,0.30)', 0.55);
  for (const brazier of world.braziers) {
    if (!brazier.lit || !seen(brazier.x, brazier.y)) continue;
    const [sx, sy] = toScreen(brazier.x + 0.5, brazier.y + 0.5);
    glow(ctx, sx, sy, TILE * 2.6, 'rgba(255,150,60,0.35)', 0.6);
  }

  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  for (const floater of world.floaters) {
    const [sx, sy] = toScreen(floater.x, floater.y);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - floater.age / 1.8);
    ctx.fillStyle = floater.colour;
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 5;
    ctx.fillText(floater.text, sx, sy - floater.age * 34);
    ctx.restore();
  }
  return cam;
}
