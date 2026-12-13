// The sidebar and the screens: a map that fills as you go, the timed and
// counted run (clock, steps, score), and title / pause / clear / end panels.
import { LEVELS, PALETTE, START_HEARTS, VIEW } from './config.js';
import { WALL, tileKey } from './maze.js';
import { PLAY_WIDTH } from './render.js';
import { SCREEN, formatTime } from './world.js';

const SIDE_X = PLAY_WIDTH;
const SIDE_W = VIEW.width - PLAY_WIDTH;

export const BUTTONS = {
  start: { x: VIEW.width / 2 - 150, y: 512, w: 300, h: 56, label: 'Light the lantern  →' },
  next: { x: VIEW.width / 2 - 150, y: 500, w: 300, h: 54, label: 'Descend deeper  →' },
  retry: { x: VIEW.width / 2 - 150, y: 500, w: 300, h: 54, label: 'Relight and retry' },
  again: { x: VIEW.width / 2 - 150, y: 520, w: 300, h: 54, label: 'A new maze, a new seed' },
  resume: { x: VIEW.width / 2 - 130, y: 360, w: 260, h: 50, label: 'Back to the dark' },
  pauseBtn: { x: SIDE_X + 18, y: VIEW.height - 58, w: 112, h: 40, label: '❚❚ Pause' },
  muteBtn: { x: SIDE_X + 142, y: VIEW.height - 58, w: 128, h: 40, label: '♪ Sound on' },
};

function panel(ctx, x, y, w, h, fill = 'rgba(13,20,30,0.92)') {
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(232,182,76,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function drawButton(ctx, button, mouse, primary = true) {
  const hover = mouse && mouse.x >= button.x && mouse.x <= button.x + button.w
    && mouse.y >= button.y && mouse.y <= button.y + button.h;
  ctx.save();
  ctx.fillStyle = primary ? (hover ? '#f0c25e' : PALETTE.brass) : (hover ? '#2a3a4a' : '#1c2936');
  ctx.strokeStyle = primary ? '#8a6420' : 'rgba(157,178,196,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(button.x, button.y, button.w, button.h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = primary ? '#2a1c05' : PALETTE.parchment;
  ctx.font = `bold ${button.h > 46 ? 20 : 15}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
  ctx.restore();
}

function hearts(ctx, x, y, count) {
  for (let i = 0; i < START_HEARTS; i += 1) {
    const hx = x + i * 23;
    ctx.save();
    ctx.translate(hx, y);
    ctx.fillStyle = i < count ? PALETTE.danger : 'rgba(120,130,145,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-11, -3, -6, -11, 0, -5);
    ctx.bezierCurveTo(6, -11, 11, -3, 0, 7);
    ctx.fill();
    ctx.restore();
  }
}

/** The parchment map: blank where you have not been, inked where you have. */
function drawMinimap(ctx, world, time) {
  const { cols, rows, grid } = world.maze;
  const boxX = SIDE_X + 16;
  const boxY = 128;
  const boxW = SIDE_W - 32;
  const cell = Math.min(boxW / cols, 252 / rows);
  const mapW = cell * cols;
  const mapH = cell * rows;
  const ox = boxX + (boxW - mapW) / 2;
  const oy = boxY + 26;
  panel(ctx, boxX, boxY, boxW, mapH + 44, 'rgba(16,22,32,0.95)');
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAP OF THE DEPTH', boxX + 12, boxY + 19);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(world.exploredRatio() * 100)}% charted`, boxX + boxW - 12, boxY + 19);

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const explored = world.explored.has(tileKey(x, y));
      ctx.fillStyle = !explored ? '#0a0f16' : grid[y * cols + x] === WALL ? '#33465a' : '#cdbb93';
      ctx.fillRect(ox + x * cell, oy + y * cell, Math.max(1, cell - 0.4), Math.max(1, cell - 0.4));
    }
  }
  const dot = (tx, ty, colour, r = 3.4) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (tx + 0.5) * cell, oy + (ty + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const seen = (x, y) => world.explored.has(tileKey(x, y));
  for (const mark of world.chalkMarks) dot(mark.x, mark.y, '#ffffff', 2.2);
  for (const b of world.braziers) if (seen(b.x, b.y)) dot(b.x, b.y, b.lit ? '#ff8a3c' : '#6b5a44');
  if (!world.keyTaken && seen(world.maze.key.x, world.maze.key.y)) dot(world.maze.key.x, world.maze.key.y, PALETTE.brass, 4);
  if (seen(world.maze.gate.x, world.maze.gate.y)) {
    ctx.fillStyle = world.gateOpen ? '#7d9b6a' : '#e8b64c';
    ctx.fillRect(ox + world.maze.gate.x * cell - 1, oy + world.maze.gate.y * cell - 1, cell + 2, cell + 2);
  }
  if (seen(world.maze.exit.x, world.maze.exit.y)) {
    const ex = ox + (world.maze.exit.x + 0.5) * cell;
    const ey = oy + (world.maze.exit.y + 0.5) * cell;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(time * 0.8);
    ctx.fillStyle = '#ffe9a8';
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(2.6, 0); ctx.lineTo(-2.6, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  for (const wisp of world.wisps) {
    if (seen(Math.floor(wisp.x), Math.floor(wisp.y))) dot(Math.floor(wisp.x), Math.floor(wisp.y), '#7fe7d2', 3);
  }
  // The keeper, pulsing so the eye finds her first.
  const px = ox + world.player.x * cell;
  const py = oy + world.player.y * cell;
  ctx.strokeStyle = 'rgba(255,107,94,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, 6 + Math.sin(time * 4) * 1.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ff6b5e';
  ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
  return boxY + mapH + 44;
}

function objectiveText(world) {
  if (!world.keyTaken) return 'Find the brass key in the side passages.';
  if (!world.gateOpen) return 'Carry the key to the locked brass gate.';
  return 'Through the gate — reach the Dawn Gate!';
}

export function drawSidebar(ctx, world, mouse, time, muted) {
  ctx.fillStyle = '#0b121c';
  ctx.fillRect(SIDE_X, 0, SIDE_W, VIEW.height);
  ctx.fillStyle = 'rgba(232,182,76,0.4)';
  ctx.fillRect(SIDE_X, 0, 2, VIEW.height);

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.brass;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('EMBERWICK', SIDE_X + 18, 38);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'italic 13px Georgia, serif';
  ctx.fillText(`Depth ${world.levelIndex + 1} of ${LEVELS.length} · ${world.level.name}`, SIDE_X + 18, 60);

  // The run, timed and counted.
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(formatTime(world.levelTime), SIDE_X + 18, 102);
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`par ${formatTime(world.level.par)} · tot ${formatTime(world.totalTime)}`, SIDE_X + 112, 102);
  hearts(ctx, SIDE_X + 222, 92, world.hearts);

  const afterMap = drawMinimap(ctx, world, time);
  let y = afterMap + 26;
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillText(`Score  ${world.score.toLocaleString('en-US')}`, SIDE_X + 18, y);
  ctx.fillText(`Steps  ${world.levelSteps}`, SIDE_X + 150, y);
  y += 24;
  const lit = world.braziers.filter((b) => b.lit).length;
  ctx.font = '14px Georgia, serif';
  ctx.fillStyle = '#ffb347';
  ctx.fillText(`Braziers lit ${lit}/${world.braziers.length}`, SIDE_X + 18, y);
  ctx.fillStyle = world.hasKey ? PALETTE.brass : PALETTE.muted;
  ctx.fillText(world.hasKey ? 'Key: in hand' : world.gateOpen ? 'Gate: open' : 'Key: not found', SIDE_X + 150, y);
  y += 24;
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillText(`Chalk marks × ${world.chalk}  (Space)`, SIDE_X + 18, y);
  // Compass to dawn, once the way is open.
  if (world.gateOpen) {
    const angle = Math.atan2(world.maze.exit.y + 0.5 - world.player.y, world.maze.exit.x + 0.5 - world.player.x);
    ctx.save();
    ctx.translate(SIDE_X + 218, y - 5);
    ctx.rotate(angle);
    ctx.fillStyle = PALETTE.dawn;
    ctx.beginPath();
    ctx.moveTo(13, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3, 0); ctx.lineTo(-7, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.dawn;
    ctx.font = '12px Georgia, serif';
    ctx.fillText('dawn', SIDE_X + 238, y);
  }
  y += 16;
  // Lantern oil: the clock you can see shrinking.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px Georgia, serif';
  ctx.fillText('LANTERN OIL', SIDE_X + 18, y + 4);
  const barX = SIDE_X + 18; const barW = SIDE_W - 36;
  ctx.fillStyle = '#1c2936';
  ctx.beginPath(); ctx.roundRect(barX, y + 10, barW, 13, 6); ctx.fill();
  const oilColour = world.oil > 35 ? '#ffb347' : world.oil > 15 ? '#ff8a3c' : PALETTE.danger;
  ctx.fillStyle = oilColour;
  if (world.oil > 0.5) {
    ctx.beginPath(); ctx.roundRect(barX, y + 10, barW * world.oil / 100, 13, 6); ctx.fill();
  }
  y += 44;
  ctx.fillStyle = PALETTE.dawn;
  ctx.font = 'italic 14.5px Georgia, serif';
  wrapText(ctx, objectiveText(world), SIDE_X + 18, y, SIDE_W - 36, 19);
  y += 42;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12.5px Georgia, serif';
  const controls = [
    'WASD / arrows — walk      Shift — hurry',
    'Click a corridor — walk there',
    'Space — chalk mark     P — pause',
    'M — sound     R — restart depth',
    `seed ${world.seed} · share it with ?seed=`,
  ];
  for (const line of controls) { ctx.fillText(line, SIDE_X + 18, y); y += 18; }

  drawButton(ctx, BUTTONS.pauseBtn, mouse, false);
  drawButton(ctx, { ...BUTTONS.muteBtn, label: muted ? '♪ Sound off' : '♪ Sound on' }, mouse, false);

  // The keeper's running commentary, over the maze's lower edge.
  if (world.message && world.clock < world.messageUntil && world.screen === SCREEN.PLAY) {
    ctx.font = 'italic 16px Georgia, serif';
    const w = Math.min(PLAY_WIDTH - 60, ctx.measureText(world.message).width + 44);
    panel(ctx, (PLAY_WIDTH - w) / 2, VIEW.height - 58, w, 42, 'rgba(10,15,23,0.88)');
    ctx.fillStyle = PALETTE.parchment;
    ctx.textAlign = 'center';
    ctx.fillText(world.message, PLAY_WIDTH / 2, VIEW.height - 31);
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
}

function dim(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(4,7,12,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function centred(ctx, text, y, font, colour) {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW.width / 2, y);
}

export function drawTitle(ctx, world, mouse, best) {
  dim(ctx, 0.45);
  const cx = VIEW.width / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(255,150,60,0.55)';
  ctx.shadowBlur = 34;
  centred(ctx, 'EMBERWICK', 168, 'bold 92px Georgia, serif', '#ffd98a');
  ctx.restore();
  centred(ctx, '— the sunken lantern maze —', 208, 'italic 24px Georgia, serif', PALETTE.parchment);
  panel(ctx, cx - 330, 238, 660, 238, 'rgba(10,16,25,0.9)');
  ctx.textAlign = 'center';
  const lines = [
    ['Five flooded depths. One lantern, always drinking its oil.', PALETTE.parchment],
    ['Find the brass key, light every brazier you can,', PALETTE.muted],
    ['and slip past the wisps to the Dawn Gate.', PALETTE.muted],
    ['', PALETTE.muted],
    ['WASD / arrows or click a corridor to walk · Shift to hurry', '#cdbb93'],
    ['Space drops a chalk mark · your map fills as you explore', '#cdbb93'],
    ['A wisp costs a heart and five seconds. Wrong turns cost oil.', '#cdbb93'],
  ];
  let y = 282;
  for (const [line, colour] of lines) {
    centred(ctx, line, y, '17px Georgia, serif', colour);
    y += 27;
  }
  if (best) {
    centred(ctx, `Best escape: ${formatTime(best.time)} · ${best.score.toLocaleString('en-US')} points`, 492, 'italic 16px Georgia, serif', PALETTE.dawn);
  }
  drawButton(ctx, BUTTONS.start, mouse);
  centred(ctx, `seed ${world.seed} — the same seed always grows the same maze`, 606, '13px Georgia, serif', PALETTE.muted);
}

export function drawPause(ctx, mouse) {
  dim(ctx, 0.66);
  centred(ctx, 'The lantern waits', 300, 'bold 44px Georgia, serif', PALETTE.parchment);
  centred(ctx, 'Paused. The wisps hold their breath.', 340, 'italic 17px Georgia, serif', PALETTE.muted);
  drawButton(ctx, BUTTONS.resume, mouse);
}

function statRows(ctx, rows, topY) {
  let y = topY;
  for (const [label, value] of rows) {
    ctx.font = '17px Georgia, serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'right';
    ctx.fillText(label, VIEW.width / 2 - 18, y);
    ctx.fillStyle = PALETTE.parchment;
    ctx.textAlign = 'left';
    ctx.fillText(value, VIEW.width / 2 + 18, y);
    y += 30;
  }
  return y;
}

export function drawClear(ctx, world, mouse) {
  dim(ctx, 0.58);
  const c = world.lastClear;
  centred(ctx, `${c.levelName} — cleared!`, 190, 'bold 46px Georgia, serif', '#ffd98a');
  centred(ctx, 'Dawn leaks through the gate behind you. Deeper still…', 228, 'italic 17px Georgia, serif', PALETTE.muted);
  panel(ctx, VIEW.width / 2 - 270, 252, 540, 222, 'rgba(10,16,25,0.92)');
  statRows(ctx, [
    ['Time', `${formatTime(c.time)}  (par ${formatTime(world.level.par)})`],
    ['Steps', `${c.steps}`],
    ['Braziers lit', `${c.braziers} / ${c.braziersTotal}`],
    ['Map charted', `${Math.round(c.explored * 100)}%`],
    ['Bonuses', `par +${c.parBonus} · chalk +${c.chalkBonus}`],
    ['Depth bonus', `+${c.gained}`],
  ], 292);
  centred(ctx, `Score ${world.score.toLocaleString('en-US')} · one heart mended`, 492, 'italic 16px Georgia, serif', PALETTE.dawn);
  drawButton(ctx, BUTTONS.next, mouse);
}

export function drawVictory(ctx, world, mouse, best, isNewBest) {
  dim(ctx, 0.5);
  centred(ctx, 'DAWN, AT LAST', 168, 'bold 64px Georgia, serif', '#ffe9a8');
  centred(ctx, 'You carried the flame through all five depths.', 208, 'italic 19px Georgia, serif', PALETTE.parchment);
  panel(ctx, VIEW.width / 2 - 270, 236, 540, 252, 'rgba(10,16,25,0.92)');
  statRows(ctx, [
    ['Total time', formatTime(world.totalTime)],
    ['Total steps', `${world.totalSteps}`],
    ['Final score', world.score.toLocaleString('en-US')],
    ['Hearts left', `${world.hearts} / ${START_HEARTS}`],
    ['Seed', `${world.seed}`],
  ], 282);
  if (isNewBest) centred(ctx, '★ A new best escape! ★', 452, 'bold 19px Georgia, serif', PALETTE.dawn);
  else if (best) centred(ctx, `Best escape: ${formatTime(best.time)} · ${best.score.toLocaleString('en-US')} points`, 452, 'italic 16px Georgia, serif', PALETTE.muted);
  drawButton(ctx, BUTTONS.again, mouse);
}

export function drawDefeat(ctx, world, mouse) {
  dim(ctx, 0.7);
  centred(ctx, 'The flame goes out', 210, 'bold 52px Georgia, serif', '#9db2c4');
  centred(ctx, `The wisps of ${world.level.name} were too many, this time.`, 252, 'italic 18px Georgia, serif', PALETTE.muted);
  panel(ctx, VIEW.width / 2 - 270, 282, 540, 190, 'rgba(10,16,25,0.92)');
  statRows(ctx, [
    ['Survived', formatTime(world.levelTime)],
    ['Steps taken', `${world.levelSteps}`],
    ['Map charted', `${Math.round(world.exploredRatio() * 100)}%`],
    ['Score', world.score.toLocaleString('en-US')],
  ], 326);
  drawButton(ctx, BUTTONS.retry, mouse);
  centred(ctx, 'or press R to relight at once', 592, '13px Georgia, serif', PALETTE.muted);
}
