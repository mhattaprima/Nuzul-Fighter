import { DIFFICULTIES, FLOOR_Y, MOVES, STAGE_HEIGHT, STAGE_WIDTH, getEndlessWaveConfig } from './moves';
import type { DifficultyId, Fighter, GameState, PlayerCharacterId } from './types';

// Crisp 1.5x internal pixel-art resolution (720x405, 16:9) for CPS-2 / Neo Geo level detail
export const RENDER_SCALE = 1.5;
export const RENDER_WIDTH = Math.round(STAGE_WIDTH * RENDER_SCALE); // 720
export const RENDER_HEIGHT = Math.round(STAGE_HEIGHT * RENDER_SCALE); // 405
const R_FLOOR_Y = Math.round(FLOOR_Y * RENDER_SCALE); // 354

// Cache pre-rendered static warnet backgrounds per difficulty tint
const stageCache = new Map<DifficultyId, HTMLCanvasElement>();

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawLineThick(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  color: string
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  ctx.fillStyle = color;
  const half = Math.floor(thickness / 2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ctx.fillRect(Math.round(x1 + dx * t) - half, Math.round(y1 + dy * t) - half, thickness, thickness);
  }
}

// ===== HIGH-CRAFT FAST PIXEL-ART ANATOMICAL PRIMITIVES =====
function fillPixelOval(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  const irx = Math.max(1, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(Math.round(cx), Math.round(cy), irx, iry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function fillTaperedCapsule(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r1: number,
  r2: number,
  color: string
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  ctx.fillStyle = color;

  if (dist < 0.5) {
    const r = Math.max(1, Math.max(r1, r2));
    ctx.beginPath();
    ctx.arc(Math.round(x1), Math.round(y1), r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const nx = -dy / dist;
  const ny = dx / dist;
  const a1 = Math.atan2(ny, nx);
  const a2 = a1 + Math.PI;

  ctx.beginPath();
  ctx.arc(x1, y1, Math.max(1, r1), a1, a2, false);
  ctx.arc(x2, y2, Math.max(1, r2), a2, a1, false);
  ctx.closePath();
  ctx.fill();
}

function drawSculptedLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r1: number,
  r2: number,
  outline: string,
  base: string,
  highlight: string,
  shadow: string
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const nx = dist > 0.01 ? -dy / dist : 0;
  const ny = dist > 0.01 ? dx / dist : -1;
  const sign = ny <= 0 ? 1 : -1;
  const hx = nx * sign;
  const hy = ny * sign;

  // 1. Crisp outer silhouette outline (1 draw call)
  fillTaperedCapsule(ctx, x1, y1, x2, y2, r1 + 1.8, r2 + 1.8, outline);
  // 2. Shadow underside volume (1 draw call)
  fillTaperedCapsule(ctx, x1, y1, x2, y2, r1, r2, shadow);
  // 3. Base lit volume shifted slightly toward light (1 draw call)
  fillTaperedCapsule(
    ctx,
    x1 + hx * 1.1,
    y1 + hy * 1.1,
    x2 + hx * 1.0,
    y2 + hy * 1.0,
    Math.max(1.5, r1 * 0.86),
    Math.max(1.5, r2 * 0.86),
    base
  );
  // 4. Crisp top-edge cel highlight strip (1 draw call)
  fillTaperedCapsule(
    ctx,
    x1 + hx * (r1 * 0.38),
    y1 + hy * (r1 * 0.38),
    x2 + hx * (r2 * 0.38),
    y2 + hy * (r2 * 0.38),
    Math.max(1, r1 * 0.36),
    Math.max(1, r2 * 0.34),
    highlight
  );
}

function drawClenchedFist(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  outline: string,
  base: string,
  hi: string,
  sh: string
): void {
  const rx = 6.5 * scale;
  const ry = 5.8 * scale;
  fillPixelOval(ctx, x, y, rx + 1.5, ry + 1.5, outline);
  fillPixelOval(ctx, x, y, rx, ry, sh);
  fillPixelOval(ctx, x + 0.8, y - 0.8, rx * 0.85, ry * 0.82, base);
  // Knuckle ridge & highlight
  px(ctx, x + 1, y - 3.5 * scale, 4 * scale, 2.5 * scale, hi);
  px(ctx, x - 3 * scale, y + 1 * scale, 5 * scale, 1.5 * scale, outline); // thumb tuck line
  px(ctx, x + 1 * scale, y + 0.5 * scale, 3 * scale, 1 * scale, sh); // finger crease
}

// ===== WARNET / ARCADE STAGE (Rendered at 480x270 then crisp-scaled to 720x405) =====
function buildWarnetStage(difficulty: DifficultyId): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = STAGE_WIDTH;
  c.height = STAGE_HEIGHT;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const tint = DIFFICULTIES[difficulty].stageTint;

  // === 1. ACOUSTIC CEILING ===
  px(ctx, 0, 0, STAGE_WIDTH, 74, '#6d6253');
  px(ctx, 0, 0, STAGE_WIDTH, 32, '#5e5548');
  ctx.fillStyle = '#474036';
  for (const gy of [18, 36, 52, 66]) {
    ctx.fillRect(0, gy, STAGE_WIDTH, 1);
  }
  const vanishX = STAGE_WIDTH / 2;
  for (let gx = -120; gx <= STAGE_WIDTH + 120; gx += 58) {
    drawLineThick(ctx, gx, 0, vanishX + (gx - vanishX) * 0.45, 74, 1, '#494136');
  }
  for (const lx of [104, 240, 372]) {
    px(ctx, lx - 32, 22, 64, 8, '#3f382f');
    px(ctx, lx - 30, 23, 60, 6, '#e6e8d4');
    px(ctx, lx - 28, 24, 56, 4, '#fffff2');
    ctx.fillStyle = 'rgba(255, 250, 210, 0.14)';
    ctx.fillRect(lx - 42, 18, 84, 18);
  }

  // === 2. BACK & SIDE WALLS ===
  px(ctx, 68, 70, 344, 108, '#9b8d75');
  px(ctx, 68, 70, 344, 6, '#5c5243');
  ctx.fillStyle = '#c4b192';
  ctx.beginPath();
  ctx.moveTo(0, 30);
  ctx.lineTo(74, 70);
  ctx.lineTo(74, 180);
  ctx.lineTo(0, 210);
  ctx.closePath();
  ctx.fill();
  px(ctx, 0, 140, 72, 2, '#9c8a6e');
  ctx.fillStyle = '#b4a182';
  ctx.beginPath();
  ctx.moveTo(STAGE_WIDTH, 30);
  ctx.lineTo(406, 70);
  ctx.lineTo(406, 180);
  ctx.lineTo(STAGE_WIDTH, 210);
  ctx.closePath();
  ctx.fill();

  // === 3. WALL DETAILS ===
  drawLineThick(ctx, 130, 78, 240, 84, 1, '#3b3732');
  drawLineThick(ctx, 240, 84, 385, 76, 1, '#3b3732');
  drawLineThick(ctx, 74, 90, 130, 78, 1, '#3b3732');

  // Wall AC
  px(ctx, 44, 66, 46, 20, '#d8d0c0');
  px(ctx, 44, 66, 46, 3, '#f0eadb');
  px(ctx, 44, 83, 46, 3, '#a89f8f');
  px(ctx, 48, 76, 38, 5, '#4b4d52');
  for (let vx = 50; vx < 84; vx += 4) px(ctx, vx, 78, 2, 1, '#26272b');
  px(ctx, 84, 71, 2, 2, '#4ad66d');

  // Hanging CRT TV
  px(ctx, 114, 72, 3, 18, '#2b2d34');
  px(ctx, 98, 86, 34, 24, '#3a3d46');
  px(ctx, 101, 89, 24, 18, '#202630');
  px(ctx, 102, 90, 22, 16, '#2f3d52');
  px(ctx, 104, 92, 10, 4, '#4e6782');

  // Posters
  px(ctx, 4, 86, 22, 34, '#29221d');
  px(ctx, 5, 87, 20, 32, '#e2c792');
  px(ctx, 5, 87, 20, 7, '#c73428');
  px(ctx, 8, 97, 8, 14, '#d96e35');
  px(ctx, 12, 99, 6, 8, '#36221c');
  px(ctx, 7, 112, 16, 4, '#b82222');

  px(ctx, 32, 92, 24, 38, '#2a2a38');
  px(ctx, 33, 93, 22, 36, '#4fa3d1');
  px(ctx, 33, 93, 22, 8, '#24588c');
  px(ctx, 36, 106, 9, 14, '#f0d4b0');
  px(ctx, 42, 108, 8, 12, '#c84b31');
  px(ctx, 35, 122, 18, 5, '#e8be3c');

  px(ctx, 64, 106, 12, 16, '#eee8da');
  px(ctx, 64, 106, 12, 4, '#c43e31');
  for (let py = 112; py < 120; py += 3) px(ctx, 66, py, 8, 1, '#8c8375');

  // === 4. STOREFRONT WINDOW ===
  px(ctx, 122, 92, 236, 84, '#6b472b');
  px(ctx, 127, 97, 226, 74, '#3c4c5c');
  px(ctx, 198, 97, 4, 74, '#6b472b');
  px(ctx, 278, 97, 4, 74, '#6b472b');
  px(ctx, 286, 102, 54, 14, '#8a2b2b');
  px(ctx, 288, 104, 50, 10, '#d9534f');
  px(ctx, 294, 107, 38, 4, '#ffd43b');
  ctx.fillStyle = 'rgba(200, 225, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(132, 97);
  ctx.lineTo(175, 97);
  ctx.lineTo(145, 171);
  ctx.lineTo(127, 171);
  ctx.closePath();
  ctx.fill();
  px(ctx, 118, 172, 244, 10, '#806d54');

  // === 5. FLOOR ===
  px(ctx, 0, 178, STAGE_WIDTH, STAGE_HEIGHT - 178, '#c9ab7a');
  px(ctx, 0, 178, STAGE_WIDTH, 18, '#a88a5d');
  px(ctx, 0, 196, STAGE_WIDTH, 14, '#bda070');
  px(ctx, 0, 210, STAGE_WIDTH, 24, '#cfb382');
  px(ctx, 0, 234, STAGE_WIDTH, 36, '#dac092');

  const rows = [178, 186, 196, 208, 222, 239, 258];
  for (const y of rows) {
    ctx.fillStyle = '#8b7048';
    ctx.fillRect(0, y, STAGE_WIDTH, 1);
    ctx.fillStyle = 'rgba(255, 242, 210, 0.25)';
    ctx.fillRect(0, y + 1, STAGE_WIDTH, 1);
  }
  for (let i = -8; i <= 8; i++) {
    const bx = vanishX + i * 54;
    const tx = vanishX + (bx - vanishX) * 0.32;
    drawLineThick(ctx, tx, 178, bx, STAGE_HEIGHT, 1, '#8c724c');
  }

  // === 6. LEFT SIDE: WARNET PC DESKS ===
  ctx.fillStyle = '#8f643c';
  ctx.beginPath();
  ctx.moveTo(0, 152);
  ctx.lineTo(192, 152);
  ctx.lineTo(192, 159);
  ctx.lineTo(0, 172);
  ctx.closePath();
  ctx.fill();
  px(ctx, 0, 160, 192, 2, '#5c3c20');
  px(ctx, 182, 159, 6, 40, '#5a4636');
  px(ctx, 90, 162, 5, 38, '#5a4636');
  px(ctx, 4, 174, 22, 34, '#b8ae99');
  px(ctx, 6, 176, 18, 8, '#99907d');
  px(ctx, 6, 186, 18, 2, '#424242');
  px(ctx, 18, 200, 3, 3, '#4ad66d');

  const pcPositions = [
    { x: 18, y: 122, s: 1.05 },
    { x: 84, y: 126, s: 0.9 },
    { x: 144, y: 129, s: 0.8 },
  ];
  for (const pc of pcPositions) {
    const w = Math.round(30 * pc.s);
    const h = Math.round(24 * pc.s);
    px(ctx, pc.x, pc.y, w, h, '#cbc1ac');
    px(ctx, pc.x, pc.y, w, 2, '#e8e0cf');
    px(ctx, pc.x + w - 4, pc.y + 2, 4, h - 2, '#9a907d');
    px(ctx, pc.x + 3, pc.y + 3, w - 8, h - 7, '#294c6e');
    px(ctx, pc.x + 4, pc.y + 4, w - 10, h - 9, '#4ea8de');
    px(ctx, pc.x + 5, pc.y + 5, Math.floor((w - 12) * 0.5), 3, '#a8e0ff');
    px(ctx, pc.x + Math.floor(w * 0.35), pc.y + h, Math.floor(w * 0.3), 4, '#8b8272');
    px(ctx, pc.x + 2, pc.y + h + 5, w + 4, 4, '#dcd4c2');
    px(ctx, pc.x + 4, pc.y + h + 6, w, 2, '#9c9382');
    const chx = pc.x + Math.floor(w / 2);
    const chy = pc.y + h + 16;
    px(ctx, chx - 11, chy, 22, 14, '#2a2e3a');
    px(ctx, chx - 9, chy + 2, 18, 10, '#3e4454');
    px(ctx, chx - 9, chy + 16, 18, 4, '#262934');
    px(ctx, chx - 2, chy + 14, 4, 14, '#1b1d24');
    px(ctx, chx - 10, chy + 27, 20, 2, '#1b1d24');
  }
  px(ctx, 56, 128, 14, 24, '#363b47');
  px(ctx, 58, 130, 10, 4, '#525866');
  px(ctx, 64, 146, 2, 2, '#ff595e');
  px(ctx, 172, 130, 11, 22, '#c8bfa9');
  px(ctx, 174, 132, 7, 3, '#7b7468');

  // === 7. RIGHT SIDE: ARCADE CABINETS & STOOLS ===
  px(ctx, 412, 84, 68, 72, '#5c3c24');
  px(ctx, 418, 90, 56, 60, '#3e4e5e');
  px(ctx, 444, 90, 4, 60, '#5c3c24');

  const cab1x = 392;
  const cab1y = 114;
  px(ctx, cab1x, cab1y, 32, 78, '#28649e');
  px(ctx, cab1x + 2, cab1y + 2, 28, 11, '#f4b942');
  px(ctx, cab1x + 5, cab1y + 5, 22, 5, '#d9480f');
  px(ctx, cab1x + 3, cab1y + 16, 26, 22, '#1a2030');
  px(ctx, cab1x + 6, cab1y + 19, 20, 16, '#2889a6');
  px(ctx, cab1x + 8, cab1y + 22, 8, 6, '#ffe066');
  px(ctx, cab1x - 4, cab1y + 39, 34, 8, '#e8e0cf');
  px(ctx, cab1x + 4, cab1y + 36, 2, 4, '#d92626');
  px(ctx, cab1x + 12, cab1y + 41, 3, 2, '#ffd43b');
  px(ctx, cab1x + 18, cab1y + 41, 3, 2, '#4ad66d');
  px(ctx, cab1x + 4, cab1y + 49, 24, 42, '#1b4772');
  px(ctx, cab1x + 10, cab1y + 58, 12, 16, '#141824');

  const cab2x = 428;
  const cab2y = 104;
  px(ctx, cab2x, cab2y, 44, 102, '#dfd7c6');
  px(ctx, cab2x + 3, cab2y + 3, 38, 13, '#e0533c');
  px(ctx, cab2x + 7, cab2y + 6, 30, 7, '#ffd43b');
  px(ctx, cab2x + 4, cab2y + 19, 36, 28, '#1e2433');
  px(ctx, cab2x + 8, cab2y + 22, 28, 22, '#2a6f97');
  px(ctx, cab2x - 6, cab2y + 48, 44, 10, '#f4efe2');
  px(ctx, cab2x + 2, cab2y + 43, 3, 6, '#d92626');
  px(ctx, cab2x + 12, cab2y + 50, 4, 3, '#339af0');
  px(ctx, cab2x + 18, cab2y + 50, 4, 3, '#d92626');
  px(ctx, cab2x + 24, cab2y + 50, 4, 3, '#ffd43b');
  px(ctx, cab2x + 5, cab2y + 60, 34, 46, '#bdb4a2');
  px(ctx, cab2x + 14, cab2y + 72, 16, 20, '#2a2e38');
  px(ctx, cab2x + 18, cab2y + 78, 3, 4, '#ff6b6b');

  for (const stool of [
    { x: 386, y: 178, s: 0.85 },
    { x: 432, y: 186, s: 1.0 },
  ]) {
    const sw = Math.round(22 * stool.s);
    px(ctx, stool.x - sw / 2, stool.y, sw, 6, '#b82525');
    px(ctx, stool.x - sw / 2 + 2, stool.y + 1, sw - 4, 2, '#e04848');
    px(ctx, stool.x - sw / 2 + 2, stool.y + 6, 2, 24, '#7a808a');
    px(ctx, stool.x + sw / 2 - 4, stool.y + 6, 2, 24, '#7a808a');
    px(ctx, stool.x - 1, stool.y + 6, 2, 22, '#5a606a');
    px(ctx, stool.x - sw / 2 + 2, stool.y + 20, sw - 4, 2, '#5a606a');
  }

  // === 8. DIFFICULTY TINT ===
  if (tint === 'afternoon') {
    ctx.fillStyle = 'rgba(255, 195, 110, 0.08)';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  } else if (tint === 'dusk') {
    ctx.fillStyle = 'rgba(55, 32, 92, 0.24)';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  } else if (tint === 'crimson') {
    ctx.fillStyle = 'rgba(92, 14, 28, 0.34)';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  }

  return c;
}

function getStageCanvas(difficulty: DifficultyId): HTMLCanvasElement {
  let cached = stageCache.get(difficulty);
  if (!cached) {
    cached = buildWarnetStage(difficulty);
    stageCache.set(difficulty, cached);
  }
  return cached;
}

function drawAnimatedSpectators(ctx: CanvasRenderingContext2D, time: number, hype: number): void {
  const S = RENDER_SCALE;
  const spectators = [
    { x: 206, shirt: '#4d904d', pants: '#344761', hair: '#2a201d', skin: '#cf956b', phase: 0.2, raise: true },
    { x: 238, shirt: '#347fa8', pants: '#2a3d52', hair: '#1d1917', skin: '#c48a62', phase: 1.4, raise: false },
    { x: 268, shirt: '#cf6a6a', pants: '#3d5875', hair: '#4a3122', skin: '#d8a27a', phase: 2.5, raise: true },
    { x: 294, shirt: '#d9d4cb', pants: '#3c5c45', hair: '#3b2b20', skin: '#cb9067', phase: 0.8, raise: true },
    { x: 358, shirt: '#5b5863', pants: '#2b2d36', hair: '#1d1917', skin: '#bd835b', phase: 3.1, raise: false },
  ];

  for (const s of spectators) {
    const bob = Math.round(Math.sin(time * (3.8 + hype * 4) + s.phase) * (1.8 + hype * 2));
    const sx = Math.round(s.x * S);
    const sy = Math.round(148 * S) + bob;

    // Legs & shoes
    px(ctx, sx - 8, sy + 26, 6, 25, s.pants);
    px(ctx, sx + 2, sy + 26, 6, 25, s.pants);
    px(ctx, sx - 9, sy + 50, 7, 4, '#25211e');
    px(ctx, sx + 2, sy + 50, 7, 4, '#25211e');

    // Torso
    px(ctx, sx - 10, sy + 7, 20, 21, s.shirt);
    px(ctx, sx - 8, sy + 5, 16, 3, s.shirt);
    px(ctx, sx - 3, sy + 5, 6, 4, s.skin);

    // Rounded head & hair
    fillPixelOval(ctx, sx, sy - 3, 6.5, 7, s.skin);
    fillPixelOval(ctx, sx, sy - 8, 7.5, 4.5, s.hair);
    px(ctx, sx - 7, sy - 8, 3, 6, s.hair);
    px(ctx, sx + 4, sy - 8, 3, 6, s.hair);
    // Eyes & cheer expression
    px(ctx, sx - 3, sy - 3, 2, 2, '#1c1917');
    px(ctx, sx + 2, sy - 3, 2, 2, '#1c1917');
    px(ctx, sx - 2, sy + 1, 4, 2, '#8c5338');

    // Cheering arms
    if (s.raise && Math.sin(time * (4 + hype * 4.5) + s.phase) > -0.35) {
      px(ctx, sx - 15, sy - 6, 5, 18, s.shirt);
      px(ctx, sx - 15, sy - 11, 5, 5, s.skin);
      px(ctx, sx + 10, sy - 8, 5, 20, s.shirt);
      px(ctx, sx + 10, sy - 13, 5, 5, s.skin);
    } else {
      px(ctx, sx - 14, sy + 9, 4, 15, s.shirt);
      px(ctx, sx - 14, sy + 22, 4, 4, s.skin);
      px(ctx, sx + 10, sy + 9, 4, 15, s.shirt);
      px(ctx, sx + 10, sy + 22, 4, 4, s.skin);
    }
  }

  // Red velvet rope stanchions
  const ropeSag = Math.round(Math.sin(time * 2.5) * 1);
  for (const postX of [190, 260, 326]) {
    const pxs = Math.round(postX * S);
    px(ctx, pxs - 3, Math.round(146 * S), 6, Math.round(32 * S), '#a7b0ba');
    px(ctx, pxs - 2, Math.round(146 * S), 2, Math.round(32 * S), '#edf2f7');
    px(ctx, pxs - 8, Math.round(176 * S), 16, 6, '#6e7680');
  }
  drawLineThick(ctx, 192 * S, 150 * S, 225 * S, 155 * S + ropeSag, 4, '#a62626');
  drawLineThick(ctx, 225 * S, 155 * S + ropeSag, 258 * S, 150 * S, 4, '#a62626');
  drawLineThick(ctx, 262 * S, 150 * S, 293 * S, 154 * S - ropeSag, 4, '#a62626');
  drawLineThick(ctx, 293 * S, 154 * S - ropeSag, 324 * S, 150 * S, 4, '#a62626');

  // Arcade screen flicker
  if (Math.sin(time * 9) > 0.2) {
    px(ctx, 438 * S, 128 * S, 22 * S, 16 * S, '#4ea8de');
    px(ctx, 442 * S, 133 * S, 6 * S, 6 * S, '#ffd43b');
    px(ctx, 452 * S, 133 * S, 6 * S, 6 * S, '#ff595e');
  }
  if (Math.sin(time * 6 + 1) > 0) {
    px(ctx, 399 * S, 134 * S, 18 * S, 12 * S, '#3b9cc2');
    px(ctx, 403 * S, 137 * S, 5 * S, 5 * S, '#ffe066');
  }
}

// ===== HIGH-CRAFT SCULPTED PIXEL-ART NUZUL SPRITE (~142px tall on 720x405!) =====
function drawNuzulSprite(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  time: number
): void {
  const isWhiteFlash = f.flashTime > 0 && Math.floor(time * 42) % 2 === 0;
  const INK = isWhiteFlash ? '#ffffff' : '#141118';
  const SKIN = isWhiteFlash ? '#ffffff' : '#cf8f5f';
  const SKIN_HI = isWhiteFlash ? '#ffffff' : '#e8ac7d';
  const SKIN_SH = isWhiteFlash ? '#ffefc4' : '#995e38';
  const HAIR = isWhiteFlash ? '#ffffff' : '#1a1514';
  const HAIR_HI = isWhiteFlash ? '#ffffff' : '#3d2e29';
  const SHIRT = isWhiteFlash ? '#ffffff' : '#be2222';
  const SHIRT_HI = isWhiteFlash ? '#ffffff' : '#df3933';
  const SHIRT_DK = isWhiteFlash ? '#ffe0b3' : '#7b1115';
  const BATIK = isWhiteFlash ? '#ffffff' : '#f7ebd2';
  const BELT = isWhiteFlash ? '#ffffff' : '#171922';
  const BELT_HI = isWhiteFlash ? '#ffffff' : '#343848';
  const PANTS = isWhiteFlash ? '#ffffff' : '#242834';
  const PANTS_HI = isWhiteFlash ? '#ffffff' : '#3c4356';
  const PANTS_SH = isWhiteFlash ? '#ffe6cc' : '#141720';
  const SHOE = isWhiteFlash ? '#ffffff' : '#1d2029';
  const SOLE = isWhiteFlash ? '#ffffff' : '#efe7d6';

  const move = f.currentMove ? MOVES[f.currentMove] : null;
  const breathe = Math.sin(time * 5.2) * 2.1;
  const walkSin = Math.sin(f.walkCycle);

  // Articulated joint coordinates in 720x405 pixel space (origin = feet center, +x = forward, -y = up)
  let hipY = -58 + breathe;
  let torsoLean = 5;
  let crouch = false;
  let knockdownRot = 0;

  let bFootX = -26;
  let bFootY = 0;
  let fFootX = 24;
  let fFootY = 0;
  let bKneeX = -15;
  let bKneeY = -30;
  let fKneeX = 16;
  let fKneeY = -30;

  // Authentic martial-arts boxing/silat guard pose (like reference image!)
  let bElbowX = 18;
  let bElbowY = -78 + breathe;
  let bHandX = 32;
  let bHandY = -92 + breathe;
  let fElbowX = -4;
  let fElbowY = -74 + breathe;
  let fHandX = 14;
  let fHandY = -88 + breathe;

  let drawFlameArc = false;
  let drawKickTrail = false;
  let drawSuperAura = false;

  if (f.state === 'walk_f' || f.state === 'walk_b') {
    bFootX = -23 + walkSin * 15;
    fFootX = 23 - walkSin * 15;
    bFootY = Math.min(0, -Math.cos(f.walkCycle) * 7);
    fFootY = Math.min(0, Math.cos(f.walkCycle) * 7);
    bKneeX = bFootX * 0.58 + 3;
    fKneeX = fFootX * 0.58 + 4;
    hipY = -58 + Math.abs(walkSin) * -3;
    torsoLean = f.state === 'walk_f' ? 8 : 1;
  } else if (f.state === 'crouch' || f.state === 'block_crouch') {
    crouch = true;
    hipY = -36;
    torsoLean = 8;
    bFootX = -22;
    fFootX = 20;
    bKneeX = -18;
    bKneeY = -20;
    fKneeX = 22;
    fKneeY = -22;
    bElbowX = 14;
    bElbowY = -56;
    bHandX = 24;
    bHandY = -68;
    fElbowX = -2;
    fElbowY = -52;
    fHandX = 14;
    fHandY = -64;
  } else if (f.state === 'block' || f.state === 'blockstun') {
    torsoLean = -4;
    bElbowX = 14;
    bElbowY = -80;
    bHandX = 20;
    bHandY = -102;
    fElbowX = 12;
    fElbowY = -74;
    fHandX = 22;
    fHandY = -94;
  } else if (f.state === 'dash_f') {
    torsoLean = 18;
    hipY = -52;
    bFootX = -32;
    fFootX = 24;
    bElbowX = 2;
    bElbowY = -70;
    bHandX = 20;
    bHandY = -82;
    fElbowX = -16;
    fElbowY = -68;
    fHandX = -6;
    fHandY = -74;
  } else if (f.state === 'dash_b') {
    torsoLean = -10;
    hipY = -54;
    bFootX = -24;
    fFootX = 28;
  } else if (f.state === 'jump') {
    torsoLean = 6;
    bFootX = -18;
    bFootY = -16;
    fFootX = 16;
    fFootY = -26;
    bKneeX = -10;
    bKneeY = -36;
    fKneeX = 22;
    fKneeY = -42;
    bHandX = 28;
    bHandY = -96;
    fHandX = 10;
    fHandY = -84;
  } else if (f.state === 'hitstun') {
    torsoLean = -14;
    hipY = -56;
    bElbowX = -8;
    bElbowY = -82;
    bHandX = -16;
    bHandY = -94;
    fElbowX = 4;
    fElbowY = -70;
    fHandX = 14;
    fHandY = -78;
  } else if (f.state === 'knockdown' || f.state === 'ko') {
    knockdownRot = -Math.PI / 2;
    hipY = -30;
  } else if (f.state === 'victory') {
    torsoLean = 2;
    bElbowX = 16;
    bElbowY = -104;
    bHandX = 20;
    bHandY = -136 + Math.sin(time * 8) * 3;
    fElbowX = -18;
    fElbowY = -78;
    fHandX = -16;
    fHandY = -94;
  } else if (f.state === 'attack' && move) {
    if (move.id === 'jab') {
      torsoLean = 11;
      fElbowX = 24;
      fElbowY = -90;
      fHandX = 52;
      fHandY = -92;
      bElbowX = 6;
      bElbowY = -80;
      bHandX = 16;
      bHandY = -88;
    } else if (move.id === 'cross') {
      torsoLean = 16;
      bElbowX = 30;
      bElbowY = -90;
      bHandX = 60;
      bHandY = -90;
      fElbowX = -14;
      fElbowY = -74;
      fHandX = -8;
      fHandY = -86;
      bFootX = -30;
      fFootX = 28;
    } else if (move.id === 'upper') {
      torsoLean = 8;
      hipY = -64;
      bElbowX = 24;
      bElbowY = -96;
      bHandX = 36;
      bHandY = -128;
      fElbowX = -14;
      fElbowY = -76;
      fHandX = -8;
      fHandY = -84;
      drawFlameArc = true;
    } else if (move.id === 'front_kick') {
      torsoLean = -8;
      fKneeX = 30;
      fKneeY = -62;
      fFootX = 62;
      fFootY = -60;
      bHandX = 14;
      bHandY = -88;
      fHandX = -10;
      fHandY = -78;
      drawKickTrail = true;
    } else if (move.id === 'roundhouse') {
      torsoLean = -14;
      hipY = -62;
      fKneeX = 32;
      fKneeY = -72;
      fFootX = 66;
      fFootY = -86;
      bHandX = -14;
      bHandY = -86;
      fHandX = -18;
      fHandY = -76;
      drawKickTrail = true;
    } else if (move.id === 'low_sweep') {
      crouch = true;
      hipY = -32;
      torsoLean = -12;
      fKneeX = 30;
      fKneeY = -20;
      fFootX = 64;
      fFootY = -6;
      bHandX = -14;
      bHandY = -44;
      fHandX = -6;
      fHandY = -38;
      drawKickTrail = true;
    } else if (move.id === 'air_punch') {
      torsoLean = 12;
      fElbowX = 22;
      fElbowY = -68;
      fHandX = 48;
      fHandY = -64;
      bFootX = -18;
      bFootY = -18;
      fFootX = 18;
      fFootY = -24;
    } else if (move.id === 'air_kick') {
      torsoLean = -14;
      fKneeX = 28;
      fKneeY = -46;
      fFootX = 58;
      fFootY = -40;
      bFootX = -22;
      bFootY = -30;
      drawKickTrail = true;
    } else if (move.id === 'garuda_upper') {
      torsoLean = 8;
      hipY = -68;
      bElbowX = 22;
      bElbowY = -104;
      bHandX = 32;
      bHandY = -142;
      fKneeX = 26;
      fKneeY = -52;
      fFootX = 22;
      fFootY = -26;
      drawFlameArc = true;
    } else if (move.id === 'dash_kick') {
      torsoLean = -10;
      hipY = -56;
      fKneeX = 34;
      fKneeY = -58;
      fFootX = 66;
      fFootY = -58;
      bFootX = -28;
      bFootY = -20;
      drawKickTrail = true;
      drawFlameArc = true;
    } else if (move.id === 'spin_flurry') {
      torsoLean = 15;
      const alt = Math.sin(time * 48) > 0;
      fElbowX = alt ? 28 : 10;
      fElbowY = -88;
      fHandX = alt ? 58 : 26;
      fHandY = alt ? -94 : -82;
      bElbowX = alt ? 10 : 30;
      bElbowY = -86;
      bHandX = alt ? 24 : 60;
      bHandY = alt ? -80 : -92;
      drawFlameArc = true;
    } else if (move.id === 'fireball') {
      torsoLean = 13;
      fElbowX = 22;
      fElbowY = -80;
      fHandX = 46;
      fHandY = -82;
      bElbowX = 24;
      bElbowY = -86;
      bHandX = 44;
      bHandY = -88;
      drawFlameArc = true;
    } else if (move.id === 'super_art') {
      torsoLean = 16;
      const alt = Math.sin(time * 55) > 0;
      fElbowX = alt ? 32 : 12;
      fElbowY = -92;
      fHandX = alt ? 66 : 30;
      fHandY = alt ? -98 : -78;
      bElbowX = alt ? 14 : 32;
      bElbowY = -84;
      bHandX = alt ? 28 : 64;
      bHandY = alt ? -78 : -96;
      drawSuperAura = true;
      drawFlameArc = true;
    }
  }

  ctx.save();
  ctx.translate(Math.round(f.x * RENDER_SCALE), Math.round(R_FLOOR_Y - f.y * RENDER_SCALE));
  ctx.scale(f.facing * f.scaleX, f.scaleY);

  if (knockdownRot !== 0) {
    ctx.translate(0, -14);
    ctx.rotate(knockdownRot);
    ctx.translate(0, 24);
  }

  // Super Aura burst
  if (drawSuperAura) {
    fillPixelOval(ctx, 4, -72, 46, 72, 'rgba(255, 190, 40, 0.28)');
    fillPixelOval(ctx, 4, -72, 54, 80, 'rgba(217, 38, 38, 0.18)');
  }

  const shY = hipY - 38;
  const bShX = torsoLean + 12;
  const fShX = torsoLean - 10;

  // === 1. BACK ARM (behind torso) ===
  drawSculptedLimb(ctx, bShX, shY, bElbowX, bElbowY, 7.5, 6.2, INK, SKIN_SH, SKIN, '#7a492a');
  drawSculptedLimb(ctx, bElbowX, bElbowY, bHandX, bHandY, 6.2, 5.2, INK, SKIN, SKIN_HI, SKIN_SH);
  // Short batik back sleeve
  const bsx = bShX + (bElbowX - bShX) * 0.56;
  const bsy = shY + (bElbowY - shY) * 0.56;
  drawSculptedLimb(ctx, bShX, shY, bsx, bsy, 8.8, 7.8, INK, SHIRT_DK, SHIRT, '#590c10');
  drawClenchedFist(ctx, bHandX, bHandY, 1.0, INK, SKIN, SKIN_HI, SKIN_SH);

  // === 2. BACK LEG (loose athletic black silat pants + sneaker) ===
  drawSculptedLimb(ctx, -6, hipY, bKneeX, bKneeY, 10.5, 8.6, INK, PANTS, PANTS_HI, PANTS_SH);
  drawSculptedLimb(ctx, bKneeX, bKneeY, bFootX, bFootY - 6, 8.4, 6.4, INK, PANTS, PANTS_HI, PANTS_SH);
  // Back shoe with crisp white midsole
  fillPixelOval(ctx, bFootX + 3, bFootY - 5, 11.5, 5.5, INK);
  fillPixelOval(ctx, bFootX + 3, bFootY - 6, 9.8, 4, SHOE);
  px(ctx, bFootX - 6, bFootY - 3, 19, 2.5, SOLE);
  px(ctx, bFootX - 6, bFootY - 1, 19, 1.5, INK);

  // === 3. FRONT LEG ===
  drawSculptedLimb(ctx, 6, hipY, fKneeX, fKneeY, 11.2, 9.2, INK, PANTS, PANTS_HI, PANTS_SH);
  drawSculptedLimb(ctx, fKneeX, fKneeY, fFootX, fFootY - 6, 8.8, 6.8, INK, PANTS, PANTS_HI, PANTS_SH);
  // Pant knee crease fold highlights
  drawLineThick(ctx, fKneeX - 4, fKneeY - 4, fKneeX + 5, fKneeY + 2, 2, PANTS_HI);
  drawLineThick(ctx, fKneeX - 3, fKneeY + 2, fKneeX + 4, fKneeY + 6, 1, PANTS_SH);
  // Front shoe
  fillPixelOval(ctx, fFootX + 4, fFootY - 5, 12.5, 5.5, INK);
  fillPixelOval(ctx, fFootX + 4, fFootY - 6, 10.6, 4, SHOE);
  px(ctx, fFootX - 7, fFootY - 3, 21, 2.5, SOLE);
  px(ctx, fFootX - 7, fFootY - 1, 21, 1.5, INK);

  // === 4. TORSO: ICONIC RED & WHITE BATIK SHIRT ===
  const tx = torsoLean - 16;
  const ty = shY - 8;
  // Shirt outline silhouette (broad shoulders -> tapered waist -> flared lower hem)
  px(ctx, tx - 2, ty - 2, 36, 26, INK);
  px(ctx, tx, ty + 22, 32, 26, INK);
  px(ctx, tx - 2, ty + 42, 36, 14, INK); // flared shirt tail below belt

  // Crimson cloth base + 3-tone shading
  px(ctx, tx, ty, 32, 24, SHIRT);
  px(ctx, tx + 2, ty + 22, 28, 24, SHIRT);
  px(ctx, tx, ty + 42, 32, 12, SHIRT);
  // Shadow on back edge + highlight on chest
  px(ctx, tx, ty, 8, 24, SHIRT_DK);
  px(ctx, tx + 2, ty + 22, 6, 24, SHIRT_DK);
  px(ctx, tx, ty + 42, 7, 12, SHIRT_DK);
  px(ctx, tx + 18, ty + 2, 12, 20, SHIRT_HI);

  // Crisp Indonesian Batik Diamond/Parang Motif across shirt & hem!
  for (let by = ty + 3; by < ty + 51; by += 8) {
    for (let bx = tx + 3; bx < tx + 29; bx += 8) {
      px(ctx, bx + 2, by, 2, 1, BATIK);
      px(ctx, bx + 1, by + 1, 1, 1, BATIK);
      px(ctx, bx + 4, by + 1, 1, 1, BATIK);
      px(ctx, bx, by + 2, 1, 2, BATIK);
      px(ctx, bx + 5, by + 2, 1, 2, BATIK);
      px(ctx, bx + 1, by + 4, 1, 1, BATIK);
      px(ctx, bx + 4, by + 4, 1, 1, BATIK);
      px(ctx, bx + 2, by + 5, 2, 1, BATIK);
      px(ctx, bx + 2, by + 2, 2, 2, SHIRT_DK);
    }
  }
  // Open V-collar + lapels
  px(ctx, tx + 13, ty, 10, 7, SKIN);
  px(ctx, tx + 15, ty + 6, 6, 4, SKIN_SH);
  drawLineThick(ctx, tx + 11, ty, tx + 16, ty + 10, 2, BATIK);
  drawLineThick(ctx, tx + 24, ty, tx + 19, ty + 10, 2, BATIK);

  // === 5. BLACK MARTIAL ARTS BELT & FLUTTERING SASH TAILS ===
  const beltY = hipY - 12;
  px(ctx, tx - 1, beltY - 1, 34, 9, INK);
  px(ctx, tx, beltY, 32, 7, BELT);
  px(ctx, tx + 2, beltY + 1, 28, 2, BELT_HI);
  // Central tied belt knot
  px(ctx, tx + 14, beltY - 2, 8, 10, INK);
  px(ctx, tx + 15, beltY - 1, 6, 8, BELT);
  px(ctx, tx + 16, beltY, 4, 2, BELT_HI);
  // Fluttering belt tails
  const sway = Math.round(Math.sin(time * 7 - f.vx * 0.04) * 4 - Math.sign(f.vx) * 3);
  drawSculptedLimb(ctx, tx + 16, beltY + 6, tx + 10 + sway, beltY + 26, 3.2, 2.6, INK, BELT, BELT_HI, '#0d0e14');
  drawSculptedLimb(ctx, tx + 20, beltY + 6, tx + 24 + sway, beltY + 23, 3.2, 2.6, INK, BELT, BELT_HI, '#0d0e14');

  // === 6. HEAD & EXPRESSIVE PIXEL FACE (Matching Nuzul reference!) ===
  const hcx = torsoLean + 4;
  const hcy = ty - (crouch ? 15 : 18);
  // Athletic neck
  drawSculptedLimb(ctx, torsoLean + 2, ty + 2, hcx - 1, hcy + 11, 6.2, 5.4, INK, SKIN_SH, SKIN, '#7a492a');

  // Head silhouette (rounded skull + sharp jawline)
  fillPixelOval(ctx, hcx, hcy, 12.5, 13.5, INK);
  px(ctx, hcx - 2, hcy + 7, 13, 8, INK); // jawline
  fillPixelOval(ctx, hcx, hcy, 11, 12, SKIN);
  px(ctx, hcx - 1, hcy + 6, 11, 7, SKIN);
  // Forehead / cheek sunlit highlight
  fillPixelOval(ctx, hcx + 4, hcy - 1, 6.5, 8.5, SKIN_HI);
  // Jaw underside shadow
  px(ctx, hcx - 4, hcy + 9, 11, 3, SKIN_SH);
  // Faded sideburn gradient & ear
  px(ctx, hcx - 9, hcy - 2, 5, 8, '#5a3f30');
  px(ctx, hcx - 7, hcy, 3, 5, '#805a42');
  fillPixelOval(ctx, hcx - 8, hcy + 3, 2.8, 3.8, SKIN);
  px(ctx, hcx - 9, hcy + 3, 2, 2, SKIN_SH);

  // Expressive determined face features (looking right/forward)
  // Thick angled brow
  px(ctx, hcx + 2, hcy - 4, 8, 2.5, HAIR);
  px(ctx, hcx + 8, hcy - 3, 3, 2, HAIR);
  // Sharp eye with white sclera & focused pupil
  px(ctx, hcx + 3, hcy - 1, 6, 3, '#ffffff');
  px(ctx, hcx + 5, hcy - 1, 3, 3, '#171412');
  px(ctx, hcx + 6, hcy - 1, 1, 1, '#ffffff');
  // Nose bridge & tip
  px(ctx, hcx + 10, hcy + 1, 3, 4, SKIN_HI);
  px(ctx, hcx + 9, hcy + 4, 3, 1.5, SKIN_SH);
  // Firm determined mouth
  px(ctx, hcx + 4, hcy + 8, 5, 1.5, '#6e3824');
  px(ctx, hcx + 5, hcy + 9.5, 3, 1, SKIN_SH);

  // Rich Curly Textured Hair Crown (organic overlapping puffs!)
  const curls = [
    { x: -9, y: -9, r: 5.5 },
    { x: -4, y: -13, r: 6.2 },
    { x: 2, y: -14, r: 6.4 },
    { x: 8, y: -12, r: 5.6 },
    { x: 11, y: -8, r: 4.2 },
    { x: -11, y: -4, r: 4.4 },
  ];
  for (const c of curls) fillPixelOval(ctx, hcx + c.x, hcy + c.y, c.r + 1.4, c.r + 1.1, INK);
  for (const c of curls) fillPixelOval(ctx, hcx + c.x, hcy + c.y, c.r, c.r * 0.88, HAIR);
  // Subtle curl sheen highlights
  fillPixelOval(ctx, hcx - 3, hcy - 14, 3.2, 2, HAIR_HI);
  fillPixelOval(ctx, hcx + 4, hcy - 15, 3.5, 2, HAIR_HI);
  fillPixelOval(ctx, hcx + 9, hcy - 12, 2.4, 1.6, HAIR_HI);

  // === 7. FRONT ARM + SHORT BATIK SLEEVE + FRONT FIST ===
  drawSculptedLimb(ctx, fShX, shY + 1, fElbowX, fElbowY, 8.2, 6.8, INK, SKIN, SKIN_HI, SKIN_SH);
  drawSculptedLimb(ctx, fElbowX, fElbowY, fHandX, fHandY, 6.8, 5.6, INK, SKIN, SKIN_HI, SKIN_SH);
  // Short batik front sleeve
  const fsx = fShX + (fElbowX - fShX) * 0.54;
  const fsy = shY + 1 + (fElbowY - (shY + 1)) * 0.54;
  drawSculptedLimb(ctx, fShX, shY + 1, fsx, fsy, 9.6, 8.4, INK, SHIRT, SHIRT_HI, SHIRT_DK);
  // Batik diamond dot on front sleeve
  const smx = (fShX + fsx) * 0.5;
  const smy = (shY + 1 + fsy) * 0.5;
  px(ctx, smx - 2, smy - 2, 2, 2, BATIK);
  px(ctx, smx + 1, smy + 1, 2, 2, BATIK);
  px(ctx, smx - 3, smy + 2, 2, 2, BATIK);
  drawClenchedFist(ctx, fHandX, fHandY, 1.06, INK, SKIN, SKIN_HI, SKIN_SH);

  // === 8. ATTACK ENERGY TRAILS ===
  if (drawFlameArc) {
    if (move?.id === 'garuda_upper' || move?.id === 'upper') {
      drawLineThick(ctx, 22, -40, 44, -92, 9, '#d92626');
      drawLineThick(ctx, 25, -48, 44, -118, 6, '#ff8c24');
      drawLineThick(ctx, 27, -64, 40, -138, 3, '#fff3a1');
    } else {
      drawLineThick(ctx, 28, -82, 72, -92, 7, '#ff6b1a');
      drawLineThick(ctx, 34, -85, 76, -86, 4, '#ffd43b');
      drawLineThick(ctx, 42, -86, 74, -86, 2, '#ffffff');
    }
  }
  if (drawKickTrail) {
    drawLineThick(ctx, 22, fFootY + 6, fFootX + 12, fFootY - 10, 6, 'rgba(255, 228, 130, 0.82)');
    drawLineThick(ctx, 28, fFootY + 2, fFootX + 10, fFootY - 8, 2, '#ffffff');
  }

  ctx.restore();
}

// ===== HIGH-CRAFT SCULPTED PIXEL-ART JAKI SHADOW MONSTER (~150px tall on 720x405!) =====
function drawJakiSprite(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  difficulty: DifficultyId,
  time: number
): void {
  const isWhiteFlash = f.flashTime > 0 && Math.floor(time * 42) % 2 === 0;
  const isExtreme = difficulty === 'extreme';
  const isHard = difficulty === 'hard' || isExtreme;
  const isTelegraph = f.aiMode === 'telegraph';

  const OUTLINE = isWhiteFlash ? '#ffffff' : isExtreme ? '#52111d' : '#1b1e2e';
  const CORE = isWhiteFlash ? '#ffffff' : '#06070c';
  const MID = isWhiteFlash ? '#ffe5e5' : '#121521';
  const RIM = isWhiteFlash
    ? '#ffffff'
    : isExtreme
      ? '#7c2033'
      : isHard
        ? '#3f3059'
        : '#2d344d';
  const EYE = isWhiteFlash ? '#ffcccc' : isTelegraph ? '#fff066' : '#ff1e2e';
  const EYE_GLOW = isTelegraph ? 'rgba(255, 200, 40, 0.55)' : 'rgba(255, 28, 44, 0.48)';

  const move = f.currentMove ? MOVES[f.currentMove] : null;
  const breathe = Math.sin(time * 4.5 + 1.1) * 2.3;
  const walkSin = Math.sin(f.walkCycle);

  let hipY = -62 + breathe;
  let torsoLean = 7;
  let knockdownRot = 0;

  let bFootX = -28;
  let bFootY = 0;
  let fFootX = 26;
  let fFootY = 0;
  let bKneeX = -16;
  let bKneeY = -32;
  let fKneeX = 18;
  let fKneeY = -32;

  // Menacing hulking fighting guard (matching reference Jaki!)
  let bElbowX = 20;
  let bElbowY = -84 + breathe;
  let bHandX = 36;
  let bHandY = -98 + breathe;
  let fElbowX = -4;
  let fElbowY = -78 + breathe;
  let fHandX = 16;
  let fHandY = -92 + breathe;
  let drawShadowSlash = false;

  if (f.state === 'walk_f' || f.state === 'walk_b') {
    bFootX = -26 + walkSin * 16;
    fFootX = 26 - walkSin * 16;
    bFootY = Math.min(0, -Math.cos(f.walkCycle) * 7);
    fFootY = Math.min(0, Math.cos(f.walkCycle) * 7);
    bKneeX = bFootX * 0.58 + 3;
    fKneeX = fFootX * 0.58 + 4;
  } else if (f.state === 'crouch' || f.state === 'block_crouch') {
    hipY = -40;
    torsoLean = 11;
    bKneeX = -19;
    bKneeY = -20;
    fKneeX = 23;
    fKneeY = -22;
    bElbowX = 16;
    bElbowY = -58;
    bHandX = 26;
    bHandY = -70;
    fElbowX = -2;
    fElbowY = -54;
    fHandX = 16;
    fHandY = -66;
  } else if (f.state === 'block' || f.state === 'blockstun') {
    torsoLean = -5;
    bElbowX = 16;
    bElbowY = -84;
    bHandX = 24;
    bHandY = -108;
    fElbowX = 14;
    fElbowY = -76;
    fHandX = 26;
    fHandY = -98;
  } else if (f.state === 'jump') {
    bFootX = -22;
    bFootY = -16;
    fFootX = 18;
    fFootY = -26;
  } else if (f.state === 'hitstun') {
    torsoLean = -16;
    hipY = -60;
    bElbowX = -12;
    bElbowY = -86;
    bHandX = -20;
    bHandY = -100;
    fElbowX = 6;
    fElbowY = -72;
    fHandX = 14;
    fHandY = -80;
  } else if (f.state === 'knockdown' || f.state === 'ko') {
    knockdownRot = -Math.PI / 2;
    hipY = -30;
  } else if (f.state === 'victory') {
    bElbowX = 22;
    bElbowY = -110;
    bHandX = 26;
    bHandY = -142;
    fElbowX = -22;
    fElbowY = -106;
    fHandX = -26;
    fHandY = -138;
  } else if (f.state === 'attack' && move) {
    if (move.id === 'shadow_jab') {
      torsoLean = 13;
      fElbowX = 26;
      fElbowY = -94;
      fHandX = 56;
      fHandY = -96;
      drawShadowSlash = true;
    } else if (move.id === 'shadow_claw') {
      torsoLean = 16;
      bElbowX = 32;
      bElbowY = -94;
      bHandX = 64;
      bHandY = -88;
      fElbowX = 20;
      fElbowY = -104;
      fHandX = 44;
      fHandY = -112;
      drawShadowSlash = true;
    } else if (move.id === 'shadow_kick') {
      torsoLean = -10;
      fKneeX = 34;
      fKneeY = -68;
      fFootX = 68;
      fFootY = -72;
      drawShadowSlash = true;
    } else if (move.id === 'shadow_sweep') {
      hipY = -36;
      torsoLean = -12;
      fKneeX = 32;
      fKneeY = -20;
      fFootX = 68;
      fFootY = -6;
      drawShadowSlash = true;
    } else if (move.id === 'shadow_lunge') {
      torsoLean = 20;
      hipY = -56;
      bElbowX = 28;
      bElbowY = -84;
      bHandX = 60;
      bHandY = -84;
      fElbowX = 22;
      fElbowY = -76;
      fHandX = 52;
      fHandY = -74;
      drawShadowSlash = true;
    } else if (move.id === 'shadow_upper') {
      torsoLean = 9;
      hipY = -72;
      bElbowX = 24;
      bElbowY = -108;
      bHandX = 34;
      bHandY = -146;
      drawShadowSlash = true;
    } else if (move.id === 'shadow_wave') {
      torsoLean = 12;
      fElbowX = 24;
      fElbowY = -84;
      fHandX = 48;
      fHandY = -84;
      bElbowX = 26;
      bElbowY = -92;
      bHandX = 46;
      bHandY = -94;
      drawShadowSlash = true;
    } else if (move.id === 'shadow_rage') {
      torsoLean = 16;
      const alt = Math.sin(time * 52) > 0;
      fElbowX = alt ? 32 : 12;
      fElbowY = -94;
      fHandX = alt ? 68 : 30;
      fHandY = alt ? -100 : -78;
      bElbowX = alt ? 14 : 32;
      bElbowY = -84;
      bHandX = alt ? 28 : 66;
      bHandY = alt ? -78 : -98;
      drawShadowSlash = true;
    }
  }

  ctx.save();
  ctx.translate(Math.round(f.x * RENDER_SCALE), Math.round(R_FLOOR_Y - f.y * RENDER_SCALE));
  ctx.scale(f.facing * f.scaleX, f.scaleY);

  if (knockdownRot !== 0) {
    ctx.translate(0, -14);
    ctx.rotate(knockdownRot);
    ctx.translate(0, 24);
  }

  // Telegraph warning pulse before heavy/special attack
  if (isTelegraph) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 28);
    ctx.strokeStyle = `rgba(255, 65, 65, ${0.5 + pulse * 0.45})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(-38 - pulse * 5, -138 - pulse * 5, 76 + pulse * 10, 138 + pulse * 10);
  }

  // Extreme crimson aura
  if (isExtreme) {
    fillPixelOval(ctx, 2, -74, 42, 74, 'rgba(180, 18, 36, 0.24)');
  }

  // === 1. ORGANIC RISING SHADOW SMOKE WISPS (behind body, curling S-curves!) ===
  const wispAnchors = [
    { x: -24, y: -24, p: 0.2 },
    { x: -16, y: -88, p: 1.5 },
    { x: 18, y: -98, p: 2.7 },
    { x: 24, y: -32, p: 3.9 },
    { x: 4, y: -116, p: 5.0 },
  ];
  for (const w of wispAnchors) {
    for (let seg = 0; seg < 6; seg++) {
      const life = ((time * 1.4 + w.p + seg * 0.16) % 1);
      const wx = w.x + Math.sin(time * 4.2 + w.p + seg * 0.8) * (4 + life * 6);
      const wy = w.y - life * 34;
      const rad = Math.max(1.5, (1 - life) * 5.2);
      ctx.globalAlpha = (1 - life) * 0.52;
      fillPixelOval(ctx, wx, wy, rad, rad * 1.25, isExtreme && seg % 2 === 0 ? '#5c0e1c' : '#0b0a12');
    }
  }
  ctx.globalAlpha = 1;

  const shY = hipY - 41;
  const bShX = torsoLean + 16;
  const fShX = torsoLean - 14;

  // === 2. BACK ARM (hulking muscular silhouette) ===
  drawSculptedLimb(ctx, bShX, shY, bElbowX, bElbowY, 9.5, 7.6, OUTLINE, CORE, RIM, '#030306');
  drawSculptedLimb(ctx, bElbowX, bElbowY, bHandX, bHandY, 7.6, 6.2, OUTLINE, CORE, RIM, '#030306');
  drawClenchedFist(ctx, bHandX, bHandY, 1.15, OUTLINE, CORE, RIM, '#030306');

  // === 3. BACK LEG (muscular quad & calf) ===
  drawSculptedLimb(ctx, -8, hipY, bKneeX, bKneeY, 11.5, 8.6, OUTLINE, CORE, RIM, '#030306');
  drawSculptedLimb(ctx, bKneeX, bKneeY, bFootX, bFootY - 4, 8.8, 5.8, OUTLINE, CORE, RIM, '#030306');
  fillPixelOval(ctx, bFootX + 4, bFootY - 4, 10.5, 4.5, OUTLINE);
  fillPixelOval(ctx, bFootX + 4, bFootY - 4, 8.8, 3.4, CORE);

  // === 4. FRONT LEG ===
  drawSculptedLimb(ctx, 8, hipY, fKneeX, fKneeY, 12.2, 9.2, OUTLINE, CORE, RIM, '#030306');
  drawSculptedLimb(ctx, fKneeX, fKneeY, fFootX, fFootY - 4, 9.2, 6.2, OUTLINE, CORE, RIM, '#030306');
  fillPixelOval(ctx, fFootX + 5, fFootY - 4, 11.5, 4.5, OUTLINE);
  fillPixelOval(ctx, fFootX + 5, fFootY - 4, 9.8, 3.4, CORE);

  // === 5. SCULPTED HEROIC V-TAPER TORSO ===
  const chestX = torsoLean + 2;
  const chestY = shY + 8;
  // Upper broad chest + lats
  fillPixelOval(ctx, chestX, chestY, 22, 16, OUTLINE);
  fillPixelOval(ctx, torsoLean + 1, chestY + 18, 15.5, 16, OUTLINE); // tapered waist/abs
  fillPixelOval(ctx, torsoLean, hipY - 2, 14.5, 10, OUTLINE); // pelvis
  fillPixelOval(ctx, chestX, chestY, 20.5, 14.5, CORE);
  fillPixelOval(ctx, torsoLean + 1, chestY + 18, 14, 14.5, CORE);
  fillPixelOval(ctx, torsoLean, hipY - 2, 13, 8.5, CORE);

  // Sculpted pectoral, clavicle & ab rim-light plates
  fillPixelOval(ctx, chestX - 7, chestY - 2, 7.5, 5.5, MID);
  fillPixelOval(ctx, chestX + 8, chestY - 2, 7.5, 5.5, MID);
  px(ctx, chestX - 11, chestY - 6, 8, 2, RIM);
  px(ctx, chestX + 4, chestY - 6, 9, 2, RIM);
  // Defined 6-pack abs highlights
  px(ctx, torsoLean - 3, chestY + 11, 5, 3, MID);
  px(ctx, torsoLean + 4, chestY + 11, 5, 3, MID);
  px(ctx, torsoLean - 2, chestY + 17, 4, 3, MID);
  px(ctx, torsoLean + 4, chestY + 17, 4, 3, MID);
  px(ctx, torsoLean - 1, chestY + 23, 4, 3, MID);
  px(ctx, torsoLean + 4, chestY + 23, 4, 3, MID);

  // === 6. STREAMLINED SHADOW HEAD + BLAZING CRIMSON EYES ===
  const hcx = torsoLean + 5;
  const hcy = shY - 19;
  // Muscular traps & neck
  fillPixelOval(ctx, torsoLean + 2, shY - 6, 12, 8, CORE);
  // Sleek dome skull
  fillPixelOval(ctx, hcx, hcy, 12, 13.5, OUTLINE);
  fillPixelOval(ctx, hcx, hcy, 10.5, 12, CORE);
  // Crown & brow rim highlight
  fillPixelOval(ctx, hcx - 2, hcy - 7, 6.5, 3.2, MID);
  px(ctx, hcx - 5, hcy - 10, 8, 2, RIM);

  // Intense glowing crimson almond eyes (slanted fiercely!)
  fillPixelOval(ctx, hcx + 5, hcy - 1, 9, 4.5, EYE_GLOW);
  // Left (inner) slanted red eye
  px(ctx, hcx + 1, hcy - 1, 4, 2, EYE);
  px(ctx, hcx + 2, hcy, 3, 1.5, EYE);
  px(ctx, hcx + 2, hcy - 1, 1.5, 1, '#ffffff');
  // Right (front) slanted red eye
  px(ctx, hcx + 7, hcy - 2, 5, 2, EYE);
  px(ctx, hcx + 8, hcy - 1, 3, 1.5, EYE);
  px(ctx, hcx + 9, hcy - 2, 1.5, 1, '#ffffff');

  // === 7. FRONT DELTOID CAP & MUSCULAR FRONT ARM ===
  fillPixelOval(ctx, fShX, shY + 1, 12, 10.5, OUTLINE);
  fillPixelOval(ctx, fShX, shY + 1, 10.5, 9, CORE);
  fillPixelOval(ctx, fShX - 1, shY - 2, 6.5, 4.2, MID);
  px(ctx, fShX - 5, shY - 6, 7, 2, RIM);

  drawSculptedLimb(ctx, fShX, shY + 2, fElbowX, fElbowY, 9.6, 8.0, OUTLINE, CORE, RIM, '#030306');
  drawSculptedLimb(ctx, fElbowX, fElbowY, fHandX, fHandY, 8.0, 6.5, OUTLINE, CORE, RIM, '#030306');
  drawClenchedFist(ctx, fHandX, fHandY, 1.2, OUTLINE, CORE, RIM, '#030306');

  // === 8. CRIMSON SHADOW SLASH FX ===
  if (drawShadowSlash) {
    drawLineThick(ctx, 26, -98, 74, -68, 7, 'rgba(255, 28, 48, 0.8)');
    drawLineThick(ctx, 32, -88, 76, -74, 3, '#120816');
    drawLineThick(ctx, 36, -92, 70, -72, 2, '#ffccd5');
  }

  ctx.restore();
}

function drawOpenPalm(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  outline: string,
  base: string,
  hi: string,
  sh: string
): void {
  fillPixelOval(ctx, x, y, 5.5 * scale, 6.8 * scale, outline);
  fillPixelOval(ctx, x, y, 4.2 * scale, 5.5 * scale, sh);
  fillPixelOval(ctx, x + 0.6, y - 0.6, 3.4 * scale, 4.6 * scale, base);
  px(ctx, x + 1 * scale, y - 5.5 * scale, 2.5 * scale, 4 * scale, hi);
  px(ctx, x - 3.5 * scale, y - 1 * scale, 2.5 * scale, 3 * scale, base);
}

// ===== HIGH-CRAFT SCULPTED PIXEL-ART RIFKY (PASKIBRA) =====
function drawRifkySprite(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  time: number
): void {
  const isWhiteFlash = f.flashTime > 0 && Math.floor(time * 42) % 2 === 0;
  const INK = isWhiteFlash ? '#ffffff' : '#141118';
  const SKIN = isWhiteFlash ? '#ffffff' : '#c9895a';
  const SKIN_HI = isWhiteFlash ? '#ffffff' : '#e4a778';
  const SKIN_SH = isWhiteFlash ? '#ffefc4' : '#945b36';
  const UNI = isWhiteFlash ? '#ffffff' : '#f0f3f8';
  const UNI_HI = isWhiteFlash ? '#ffffff' : '#ffffff';
  const UNI_SH = isWhiteFlash ? '#e8edf7' : '#b7c2d6';
  const UNI_DK = isWhiteFlash ? '#d8e0f0' : '#8d99b0';
  const RED = isWhiteFlash ? '#ffffff' : '#d62828';
  const RED_DK = isWhiteFlash ? '#ffd6d6' : '#921414';
  const GREEN = isWhiteFlash ? '#ffffff' : '#1e9e4a';
  const GOLD = isWhiteFlash ? '#ffffff' : '#ffd43b';
  const PECI = isWhiteFlash ? '#ffffff' : '#171922';
  const PECI_HI = isWhiteFlash ? '#ffffff' : '#32374a';
  const SHOE = isWhiteFlash ? '#ffffff' : '#161820';
  const SHOE_HI = isWhiteFlash ? '#ffffff' : '#404659';

  const move = f.currentMove ? MOVES[f.currentMove] : null;
  const breathe = Math.sin(time * 5.2) * 1.9;
  const walkSin = Math.sin(f.walkCycle);

  let hipY = -58 + breathe;
  let torsoLean = 4;
  let crouch = false;
  let knockdownRot = 0;

  let bFootX = -25;
  let bFootY = 0;
  let fFootX = 24;
  let fFootY = 0;
  let bKneeX = -14;
  let bKneeY = -30;
  let fKneeX = 16;
  let fKneeY = -30;

  // Disciplined Paskibra martial guard (white gloves raised crisp!)
  let bElbowX = 18;
  let bElbowY = -80 + breathe;
  let bHandX = 32;
  let bHandY = -96 + breathe;
  let fElbowX = -4;
  let fElbowY = -75 + breathe;
  let fHandX = 14;
  let fHandY = -90 + breathe;

  let drawPbbArc = false;
  let drawKickTrail = false;
  let drawSuperAura = false;

  if (f.state === 'walk_f' || f.state === 'walk_b') {
    // Crisp high-knee Paskibra marching step!
    bFootX = -22 + walkSin * 18;
    fFootX = 22 - walkSin * 18;
    bFootY = Math.min(0, -Math.cos(f.walkCycle) * 11);
    fFootY = Math.min(0, Math.cos(f.walkCycle) * 11);
    bKneeX = bFootX * 0.62 + 5;
    fKneeX = fFootX * 0.62 + 6;
    bKneeY = -32 + bFootY * 0.45;
    fKneeY = -32 + fFootY * 0.45;
    hipY = -59 + Math.abs(walkSin) * -2.5;
    torsoLean = f.state === 'walk_f' ? 6 : 1;
  } else if (f.state === 'crouch' || f.state === 'block_crouch') {
    crouch = true;
    hipY = -36;
    torsoLean = 7;
    bFootX = -22;
    fFootX = 20;
    bKneeX = -18;
    bKneeY = -20;
    fKneeX = 22;
    fKneeY = -22;
    bElbowX = 14;
    bElbowY = -56;
    bHandX = 24;
    bHandY = -68;
    fElbowX = -2;
    fElbowY = -52;
    fHandX = 14;
    fHandY = -64;
  } else if (f.state === 'block' || f.state === 'blockstun') {
    torsoLean = -3;
    bElbowX = 14;
    bElbowY = -82;
    bHandX = 20;
    bHandY = -104;
    fElbowX = 12;
    fElbowY = -76;
    fHandX = 22;
    fHandY = -96;
  } else if (f.state === 'dash_f') {
    torsoLean = 17;
    hipY = -53;
    bFootX = -32;
    fFootX = 24;
    bHandX = 22;
    bHandY = -84;
    fHandX = -6;
    fHandY = -74;
  } else if (f.state === 'dash_b') {
    torsoLean = -9;
    hipY = -55;
    bFootX = -24;
    fFootX = 28;
  } else if (f.state === 'jump') {
    torsoLean = 5;
    bFootX = -18;
    bFootY = -16;
    fFootX = 16;
    fFootY = -26;
    bKneeX = -10;
    bKneeY = -36;
    fKneeX = 22;
    fKneeY = -42;
    bHandX = 28;
    bHandY = -98;
    fHandX = 10;
    fHandY = -86;
  } else if (f.state === 'hitstun') {
    torsoLean = -14;
    hipY = -56;
    bElbowX = -8;
    bElbowY = -82;
    bHandX = -16;
    bHandY = -94;
    fElbowX = 4;
    fElbowY = -70;
    fHandX = 14;
    fHandY = -78;
  } else if (f.state === 'knockdown' || f.state === 'ko') {
    knockdownRot = -Math.PI / 2;
    hipY = -30;
  } else if (f.state === 'victory') {
    // Iconic crisp Paskibra ceremonial salute!
    torsoLean = 0;
    bFootX = -10;
    fFootX = 10;
    bKneeX = -6;
    fKneeX = 6;
    fElbowX = 22;
    fElbowY = -94;
    fHandX = 16;
    fHandY = -114;
    bElbowX = -10;
    bElbowY = -74;
    bHandX = -12;
    bHandY = -56;
  } else if (f.state === 'attack' && move) {
    if (move.id === 'rifky_jab') {
      torsoLean = 10;
      fElbowX = 24;
      fElbowY = -90;
      fHandX = 54;
      fHandY = -92;
      bElbowX = 6;
      bElbowY = -80;
      bHandX = 16;
      bHandY = -88;
    } else if (move.id === 'rifky_cross') {
      torsoLean = 15;
      bElbowX = 30;
      bElbowY = -90;
      bHandX = 62;
      bHandY = -90;
      fElbowX = -14;
      fElbowY = -74;
      fHandX = -8;
      fHandY = -86;
      bFootX = -30;
      fFootX = 28;
    } else if (move.id === 'rifky_upper' || move.id === 'pbb_hormat') {
      torsoLean = 7;
      hipY = move.id === 'pbb_hormat' ? -68 : -64;
      bElbowX = 24;
      bElbowY = -104;
      bHandX = 34;
      bHandY = move.id === 'pbb_hormat' ? -144 : -130;
      fElbowX = -14;
      fElbowY = -76;
      fHandX = -8;
      fHandY = -84;
      if (move.id === 'pbb_hormat') {
        fKneeX = 26;
        fKneeY = -52;
        fFootX = 22;
        fFootY = -26;
      }
      drawPbbArc = true;
    } else if (move.id === 'rifky_kick') {
      torsoLean = -6;
      fKneeX = 30;
      fKneeY = -62;
      fFootX = 64;
      fFootY = -60;
      bHandX = 14;
      bHandY = -88;
      fHandX = -10;
      fHandY = -78;
      drawKickTrail = true;
    } else if (move.id === 'rifky_roundhouse') {
      torsoLean = -14;
      hipY = -62;
      fKneeX = 32;
      fKneeY = -72;
      fFootX = 68;
      fFootY = -86;
      bHandX = -14;
      bHandY = -86;
      fHandX = -18;
      fHandY = -76;
      drawKickTrail = true;
    } else if (move.id === 'rifky_sweep') {
      crouch = true;
      hipY = -32;
      torsoLean = -12;
      fKneeX = 30;
      fKneeY = -20;
      fFootX = 64;
      fFootY = -6;
      bHandX = -14;
      bHandY = -44;
      fHandX = -6;
      fHandY = -38;
      drawKickTrail = true;
    } else if (move.id === 'rifky_air_p') {
      torsoLean = 12;
      fElbowX = 22;
      fElbowY = -68;
      fHandX = 48;
      fHandY = -64;
      bFootX = -18;
      bFootY = -18;
      fFootX = 18;
      fFootY = -24;
    } else if (move.id === 'rifky_air_k') {
      torsoLean = -14;
      fKneeX = 28;
      fKneeY = -46;
      fFootX = 58;
      fFootY = -40;
      bFootX = -22;
      bFootY = -30;
      drawKickTrail = true;
    } else if (move.id === 'pbb_langkah_tegap') {
      // Rhythmic high-step marching rush!
      const step = Math.sin(time * 42) > 0;
      torsoLean = 10;
      hipY = -60;
      fKneeX = step ? 34 : 18;
      fKneeY = step ? -58 : -32;
      fFootX = step ? 64 : 26;
      fFootY = step ? -48 : -6;
      bFootX = step ? -26 : -14;
      bHandX = step ? 54 : 24;
      bHandY = -92;
      fHandX = step ? 14 : 56;
      fHandY = -88;
      drawPbbArc = true;
      drawKickTrail = true;
    } else if (move.id === 'pbb_hadap_serang') {
      torsoLean = 14;
      const alt = Math.sin(time * 48) > 0;
      fElbowX = alt ? 28 : 10;
      fElbowY = -88;
      fHandX = alt ? 58 : 26;
      fHandY = alt ? -94 : -82;
      bElbowX = alt ? 10 : 30;
      bElbowY = -86;
      bHandX = alt ? 24 : 60;
      bHandY = alt ? -80 : -92;
      drawPbbArc = true;
    } else if (move.id === 'pbb_komando') {
      torsoLean = 10;
      fElbowX = 26;
      fElbowY = -90;
      fHandX = 56;
      fHandY = -96;
      bElbowX = 8;
      bElbowY = -78;
      bHandX = 16;
      bHandY = -70;
      drawPbbArc = true;
    } else if (move.id === 'pbb_formasi_garuda') {
      torsoLean = 16;
      const alt = Math.sin(time * 55) > 0;
      fElbowX = alt ? 32 : 12;
      fElbowY = -92;
      fHandX = alt ? 66 : 30;
      fHandY = alt ? -98 : -78;
      bElbowX = alt ? 14 : 32;
      bElbowY = -84;
      bHandX = alt ? 28 : 64;
      bHandY = alt ? -78 : -96;
      drawSuperAura = true;
      drawPbbArc = true;
    }
  }

  ctx.save();
  ctx.translate(Math.round(f.x * RENDER_SCALE), Math.round(R_FLOOR_Y - f.y * RENDER_SCALE));
  ctx.scale(f.facing * f.scaleX, f.scaleY);

  if (knockdownRot !== 0) {
    ctx.translate(0, -14);
    ctx.rotate(knockdownRot);
    ctx.translate(0, 24);
  }

  if (drawSuperAura) {
    fillPixelOval(ctx, 4, -72, 48, 74, 'rgba(255, 255, 255, 0.28)');
    fillPixelOval(ctx, 4, -72, 56, 82, 'rgba(214, 40, 40, 0.24)');
  }

  const shY = hipY - 38;
  const bShX = torsoLean + 12;
  const fShX = torsoLean - 10;

  // === 1. BACK ARM (Long white Paskibra sleeve + white ceremonial glove) ===
  drawSculptedLimb(ctx, bShX, shY, bElbowX, bElbowY, 7.8, 6.6, INK, UNI_SH, UNI, UNI_DK);
  drawSculptedLimb(ctx, bElbowX, bElbowY, bHandX, bHandY, 6.4, 5.4, INK, UNI, UNI_HI, UNI_SH);
  drawClenchedFist(ctx, bHandX, bHandY, 1.0, INK, UNI_HI, '#ffffff', UNI_SH);

  // === 2. BACK LEG (Crisp white trousers + black formal dress shoes) ===
  drawSculptedLimb(ctx, -6, hipY, bKneeX, bKneeY, 10.2, 8.2, INK, UNI, UNI_HI, UNI_SH);
  drawSculptedLimb(ctx, bKneeX, bKneeY, bFootX, bFootY - 6, 8.0, 6.2, INK, UNI, UNI_HI, UNI_SH);
  fillPixelOval(ctx, bFootX + 3, bFootY - 5, 11.5, 5.2, INK);
  fillPixelOval(ctx, bFootX + 3, bFootY - 6, 9.6, 3.8, SHOE);
  px(ctx, bFootX + 3, bFootY - 8, 6, 2, SHOE_HI);

  // === 3. FRONT LEG ===
  drawSculptedLimb(ctx, 6, hipY, fKneeX, fKneeY, 10.8, 8.6, INK, UNI, UNI_HI, UNI_SH);
  drawSculptedLimb(ctx, fKneeX, fKneeY, fFootX, fFootY - 6, 8.4, 6.4, INK, UNI, UNI_HI, UNI_SH);
  drawLineThick(ctx, fKneeX - 3, fKneeY - 3, fKneeX + 4, fKneeY + 2, 1, UNI_DK);
  fillPixelOval(ctx, fFootX + 4, fFootY - 5, 12.2, 5.2, INK);
  fillPixelOval(ctx, fFootX + 4, fFootY - 6, 10.4, 3.8, SHOE);
  px(ctx, fFootX + 4, fFootY - 8, 7, 2, SHOE_HI);

  // === 4. TORSO: CRISP WHITE PASKIBRA CEREMONIAL JACKET ===
  const tx = torsoLean - 16;
  const ty = shY - 8;
  px(ctx, tx - 2, ty - 2, 36, 26, INK);
  px(ctx, tx, ty + 22, 32, 26, INK);
  px(ctx, tx - 2, ty + 42, 36, 16, INK); // tailored jacket hem

  px(ctx, tx, ty, 32, 24, UNI);
  px(ctx, tx + 2, ty + 22, 28, 24, UNI);
  px(ctx, tx, ty + 42, 32, 14, UNI);
  // Crisp tailoring shading
  px(ctx, tx, ty, 8, 24, UNI_SH);
  px(ctx, tx + 2, ty + 22, 6, 24, UNI_SH);
  px(ctx, tx, ty + 42, 7, 14, UNI_SH);
  px(ctx, tx + 16, ty + 2, 14, 20, UNI_HI);
  // Center button placket & tailored chest pockets
  px(ctx, tx + 15, ty + 11, 2, 32, UNI_DK);
  px(ctx, tx + 4, ty + 15, 9, 10, UNI_DK);
  px(ctx, tx + 5, ty + 16, 7, 8, UNI);
  px(ctx, tx + 4, ty + 15, 9, 3, UNI_SH);
  px(ctx, tx + 20, ty + 15, 9, 10, UNI_DK);
  px(ctx, tx + 21, ty + 16, 7, 8, UNI);
  px(ctx, tx + 20, ty + 15, 9, 3, UNI_SH);
  // Indonesian medal ribbon pin bar on chest!
  px(ctx, tx + 21, ty + 11, 7, 3, INK);
  px(ctx, tx + 22, ty + 12, 2, 1.5, RED);
  px(ctx, tx + 24, ty + 12, 2, 1.5, '#ffffff');
  px(ctx, tx + 26, ty + 12, 1.5, 1.5, GREEN);

  // Red ascot/collar neckerchief
  px(ctx, tx + 10, ty, 14, 11, INK);
  px(ctx, tx + 11, ty, 12, 9, RED);
  px(ctx, tx + 11, ty, 4, 8, RED_DK);
  // Crisp white open jacket lapels
  drawLineThick(ctx, tx + 9, ty, tx + 14, ty + 12, 2, UNI_HI);
  drawLineThick(ctx, tx + 24, ty, tx + 19, ty + 12, 2, UNI_HI);
  // Green & gold Paskibra shoulder epaulets!
  px(ctx, tx - 1, ty - 2, 10, 5, INK);
  px(ctx, tx, ty - 1, 8, 3, GREEN);
  px(ctx, tx, ty - 1, 2, 3, GOLD);
  px(ctx, tx + 23, ty - 2, 10, 5, INK);
  px(ctx, tx + 24, ty - 1, 8, 3, GREEN);
  px(ctx, tx + 30, ty - 1, 2, 3, GOLD);

  // === 5. WHITE CEREMONIAL BELT WITH SILVER BUCKLE ===
  const beltY = hipY - 12;
  px(ctx, tx - 1, beltY - 1, 34, 8, INK);
  px(ctx, tx, beltY, 32, 6, UNI_HI);
  px(ctx, tx, beltY + 4, 32, 2, UNI_SH);
  px(ctx, tx + 13, beltY - 1, 8, 8, INK);
  px(ctx, tx + 14, beltY, 6, 6, '#cfd8e3');
  px(ctx, tx + 15, beltY + 1, 3, 4, '#ffffff');

  // === 6. HEAD + BLACK PECI WITH GOLD GARUDA EMBLEM ===
  const hcx = torsoLean + 4;
  const hcy = ty - (crouch ? 15 : 18);
  drawSculptedLimb(ctx, torsoLean + 2, ty + 2, hcx - 1, hcy + 11, 5.8, 5.2, INK, SKIN_SH, SKIN, '#7a492a');

  fillPixelOval(ctx, hcx, hcy, 12, 13, INK);
  px(ctx, hcx - 2, hcy + 7, 13, 7.5, INK);
  fillPixelOval(ctx, hcx, hcy, 10.6, 11.6, SKIN);
  px(ctx, hcx - 1, hcy + 6, 10.8, 6.6, SKIN);
  fillPixelOval(ctx, hcx + 4, hcy - 1, 6, 8, SKIN_HI);
  px(ctx, hcx - 4, hcy + 9, 10, 2.5, SKIN_SH);
  // Neat short black hair beneath peci + ear
  px(ctx, hcx - 10, hcy - 6, 6, 10, '#181414');
  fillPixelOval(ctx, hcx - 8, hcy + 2, 2.6, 3.6, SKIN);

  // Determined Paskibra face
  px(ctx, hcx + 2, hcy - 4, 8, 2.5, '#181414');
  px(ctx, hcx + 3, hcy - 1, 6, 3, '#ffffff');
  px(ctx, hcx + 5, hcy - 1, 3, 3, '#171412');
  px(ctx, hcx + 6, hcy - 1, 1, 1, '#ffffff');
  px(ctx, hcx + 10, hcy + 1, 2.8, 4, SKIN_HI);
  px(ctx, hcx + 4, hcy + 8, 5, 1.5, '#6e3824');

  // Black Peci / Songkok cap with Gold Garuda Pin!
  px(ctx, hcx - 12, hcy - 18, 24, 13, INK);
  px(ctx, hcx - 10, hcy - 17, 20, 11, PECI);
  px(ctx, hcx - 8, hcy - 16, 16, 3, PECI_HI);
  // Gold Garuda badge on front of peci
  px(ctx, hcx + 4, hcy - 14, 5, 5, GOLD);
  px(ctx, hcx + 5, hcy - 13, 3, 3, '#e09f1f');
  px(ctx, hcx + 6, hcy - 14, 1.5, 2, '#fff5a8');

  // === 7. FRONT ARM + RED-GOLD SLEEVE PATCH + WHITE GLOVE ===
  drawSculptedLimb(ctx, fShX, shY + 1, fElbowX, fElbowY, 8.4, 7.0, INK, UNI, UNI_HI, UNI_SH);
  drawSculptedLimb(ctx, fElbowX, fElbowY, fHandX, fHandY, 6.8, 5.6, INK, UNI, UNI_HI, UNI_SH);
  // Paskibra sleeve badge
  const smx = fShX + (fElbowX - fShX) * 0.38;
  const smy = shY + 1 + (fElbowY - (shY + 1)) * 0.38;
  px(ctx, smx - 3, smy - 3, 6, 6, INK);
  px(ctx, smx - 2, smy - 2, 4, 4, RED);
  px(ctx, smx - 1, smy - 1, 2, 2, GOLD);
  drawClenchedFist(ctx, fHandX, fHandY, 1.04, INK, UNI_HI, '#ffffff', UNI_SH);

  // === 8. RED-WHITE PASKIBRA ENERGY TRAILS ===
  if (drawPbbArc) {
    if (move?.id === 'pbb_hormat' || move?.id === 'rifky_upper') {
      drawLineThick(ctx, 22, -42, 44, -96, 9, '#d62828');
      drawLineThick(ctx, 25, -52, 44, -124, 6, '#ffffff');
      drawLineThick(ctx, 27, -68, 40, -142, 3, '#ffd43b');
    } else {
      drawLineThick(ctx, 26, -84, 74, -92, 7, '#d62828');
      drawLineThick(ctx, 34, -86, 76, -88, 4, '#ffffff');
      drawLineThick(ctx, 42, -88, 72, -88, 2, '#ffd43b');
    }
  }
  if (drawKickTrail) {
    drawLineThick(ctx, 22, fFootY + 6, fFootX + 12, fFootY - 10, 6, 'rgba(255, 255, 255, 0.85)');
    drawLineThick(ctx, 28, fFootY + 2, fFootX + 10, fFootY - 8, 2, '#d62828');
  }

  ctx.restore();
}

// ===== WOODEN FOLDING TABLE WEAPON HELPER (FOR AUREL!) =====
function drawFoldingTable(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angleRad: number,
  isWhiteFlash: boolean
): void {
  const INK = isWhiteFlash ? '#ffffff' : '#141118';
  const WOOD = isWhiteFlash ? '#ffffff' : '#d6ae77';
  const WOOD_HI = isWhiteFlash ? '#ffffff' : '#edd0a3';
  const WOOD_SH = isWhiteFlash ? '#ffe8cc' : '#a87d4a';
  const GRAIN = isWhiteFlash ? '#fff2e0' : '#be925d';
  const LEG = isWhiteFlash ? '#ffffff' : '#232630';
  const LEG_HI = isWhiteFlash ? '#ffffff' : '#4f566b';

  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  ctx.rotate(angleRad);

  const w = 36;
  const h = 70;
  const x0 = -w / 2;
  const y0 = -h / 2;

  // Crisp outer outline & tabletop board
  px(ctx, x0 - 2, y0 - 2, w + 4, h + 4, INK);
  px(ctx, x0, y0, w, h, WOOD);
  px(ctx, x0, y0, 5, h, WOOD_HI);
  px(ctx, x0 + w - 5, y0, 5, h, WOOD_SH);
  px(ctx, x0, y0 + h - 4, w, 4, WOOD_SH);

  // Subtle vertical wood grain lines
  px(ctx, x0 + 9, y0 + 4, 2, h - 8, GRAIN);
  px(ctx, x0 + 17, y0 + 3, 2, h - 6, GRAIN);
  px(ctx, x0 + 25, y0 + 5, 2, h - 10, GRAIN);

  // 4 folded dark metal legs with mounting brackets (iconic underside detail from reference!)
  const legSlots = [
    { lx: x0 + 6, ly: y0 + 8 },
    { lx: x0 + w - 12, ly: y0 + 8 },
    { lx: x0 + 6, ly: y0 + h - 28 },
    { lx: x0 + w - 12, ly: y0 + h - 28 },
  ];
  for (const leg of legSlots) {
    // Mounting bracket plate
    px(ctx, leg.lx - 1, leg.ly - 1, 8, 6, INK);
    px(ctx, leg.lx, leg.ly, 6, 4, '#393e4f');
    // Folded metal tube leg
    px(ctx, leg.lx, leg.ly + 2, 6, 20, INK);
    px(ctx, leg.lx + 1, leg.ly + 3, 4, 18, LEG);
    px(ctx, leg.lx + 2, leg.ly + 4, 1.5, 16, LEG_HI);
  }

  ctx.restore();
}

// ===== HIGH-CRAFT SCULPTED PIXEL-ART AUREL (MEJA LIPAT WIELDER) =====
function drawAurelSprite(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  time: number
): void {
  const isWhiteFlash = f.flashTime > 0 && Math.floor(time * 42) % 2 === 0;
  const INK = isWhiteFlash ? '#ffffff' : '#141118';
  const SKIN = isWhiteFlash ? '#ffffff' : '#e2a982';
  const SKIN_HI = isWhiteFlash ? '#ffffff' : '#f5c7a6';
  const SKIN_SH = isWhiteFlash ? '#ffefc4' : '#b87d58';
  const HAIR = isWhiteFlash ? '#ffffff' : '#251916';
  const HAIR_HI = isWhiteFlash ? '#ffffff' : '#4d362f';
  const TOP = isWhiteFlash ? '#ffffff' : '#232632';
  const TOP_HI = isWhiteFlash ? '#ffffff' : '#3d4256';
  const TOP_SH = isWhiteFlash ? '#d8dde8' : '#13151d';
  const PANTS = isWhiteFlash ? '#ffffff' : '#1f222d';
  const PANTS_HI = isWhiteFlash ? '#ffffff' : '#353a4c';
  const PANTS_SH = isWhiteFlash ? '#d8dde8' : '#101218';

  const move = f.currentMove ? MOVES[f.currentMove] : null;
  const breathe = Math.sin(time * 5.0) * 2.0;
  const walkSin = Math.sin(f.walkCycle);

  let hipY = -56 + breathe;
  let torsoLean = 4;
  let crouch = false;
  let knockdownRot = 0;

  let bFootX = -24;
  let bFootY = 0;
  let fFootX = 24;
  let fFootY = 0;
  let bKneeX = -14;
  let bKneeY = -29;
  let fKneeX = 16;
  let fKneeY = -29;

  // Hands gripping the wooden folding table upright in front of her!
  let bElbowX = 16;
  let bElbowY = -88 + breathe;
  let bHandX = 24;
  let bHandY = -104 + breathe;
  let fElbowX = 6;
  let fElbowY = -74 + breathe;
  let fHandX = 26;
  let fHandY = -78 + breathe;

  // Dynamic folding table center & angle!
  let tableX = 28;
  let tableY = -74 + breathe;
  let tableAngle = -0.06;

  let drawWoodArc = false;
  let drawSuperAura = false;

  if (f.state === 'walk_f' || f.state === 'walk_b') {
    bFootX = -22 + walkSin * 15;
    fFootX = 22 - walkSin * 15;
    bFootY = Math.min(0, -Math.cos(f.walkCycle) * 7);
    fFootY = Math.min(0, Math.cos(f.walkCycle) * 7);
    bKneeX = bFootX * 0.58 + 3;
    fKneeX = fFootX * 0.58 + 4;
    hipY = -56 + Math.abs(walkSin) * -2.5;
    tableY = -74 + Math.abs(walkSin) * -3;
    tableAngle = -0.04 + walkSin * 0.05;
  } else if (f.state === 'crouch' || f.state === 'block_crouch') {
    crouch = true;
    hipY = -36;
    torsoLean = 8;
    bKneeX = -18;
    bKneeY = -20;
    fKneeX = 22;
    fKneeY = -22;
    tableX = 26;
    tableY = -44;
    tableAngle = 0.04;
    bHandX = 24;
    bHandY = -62;
    fHandX = 24;
    fHandY = -44;
  } else if (f.state === 'block' || f.state === 'blockstun') {
    torsoLean = -4;
    tableX = 30;
    tableY = -72;
    tableAngle = 0;
    bHandX = 22;
    bHandY = -94;
    fHandX = 22;
    fHandY = -70;
  } else if (f.state === 'dash_f') {
    torsoLean = 16;
    hipY = -52;
    bFootX = -30;
    fFootX = 24;
    tableX = 38;
    tableY = -68;
    tableAngle = 0.14;
    bHandX = 28;
    bHandY = -88;
    fHandX = 28;
    fHandY = -66;
  } else if (f.state === 'dash_b') {
    torsoLean = -10;
    tableX = 22;
    tableY = -74;
    tableAngle = -0.14;
  } else if (f.state === 'jump') {
    bFootX = -18;
    bFootY = -16;
    fFootX = 16;
    fFootY = -24;
    bKneeX = -10;
    bKneeY = -36;
    fKneeX = 22;
    fKneeY = -42;
    tableX = 28;
    tableY = -76;
    tableAngle = -0.18;
  } else if (f.state === 'hitstun') {
    torsoLean = -14;
    tableX = 14;
    tableY = -82;
    tableAngle = -0.42;
    bHandX = 10;
    bHandY = -96;
    fHandX = 12;
    fHandY = -76;
  } else if (f.state === 'knockdown' || f.state === 'ko') {
    knockdownRot = -Math.PI / 2;
    hipY = -30;
    tableX = 22;
    tableY = -56;
    tableAngle = 0.35;
  } else if (f.state === 'victory') {
    // Triumphantly lifting the folding table overhead!
    torsoLean = 0;
    tableX = 4;
    tableY = -132 + Math.sin(time * 7) * 3;
    tableAngle = Math.PI / 2;
    bElbowX = 18;
    bElbowY = -106;
    bHandX = 22;
    bHandY = -126;
    fElbowX = -16;
    fElbowY = -104;
    fHandX = -14;
    fHandY = -126;
  } else if (f.state === 'attack' && move) {
    if (move.id === 'aurel_jab') {
      torsoLean = 12;
      tableX = 52;
      tableY = -76;
      tableAngle = 0.25;
      bHandX = 42;
      bHandY = -94;
      fHandX = 44;
      fHandY = -72;
      drawWoodArc = true;
    } else if (move.id === 'aurel_cross') {
      torsoLean = 16;
      tableX = 62;
      tableY = -74;
      tableAngle = 1.15;
      bHandX = 44;
      bHandY = -88;
      fHandX = 48;
      fHandY = -74;
      drawWoodArc = true;
    } else if (move.id === 'aurel_upper' || move.id === 'meja_angkat') {
      torsoLean = 8;
      hipY = move.id === 'meja_angkat' ? -66 : -62;
      tableX = 40;
      tableY = move.id === 'meja_angkat' ? -128 : -116;
      tableAngle = -0.78;
      bHandX = 32;
      bHandY = -114;
      fHandX = 26;
      fHandY = -98;
      drawWoodArc = true;
    } else if (move.id === 'aurel_kick') {
      torsoLean = 12;
      tableX = 58;
      tableY = -66;
      tableAngle = 0.08;
      bHandX = 44;
      bHandY = -84;
      fHandX = 44;
      fHandY = -62;
      drawWoodArc = true;
    } else if (move.id === 'aurel_roundhouse') {
      torsoLean = 16;
      tableX = 66;
      tableY = -72;
      tableAngle = 1.48;
      bHandX = 46;
      bHandY = -82;
      fHandX = 40;
      fHandY = -70;
      drawWoodArc = true;
    } else if (move.id === 'aurel_sweep') {
      crouch = true;
      hipY = -32;
      torsoLean = 14;
      tableX = 58;
      tableY = -22;
      tableAngle = 1.52;
      bHandX = 34;
      bHandY = -34;
      fHandX = 42;
      fHandY = -24;
      drawWoodArc = true;
    } else if (move.id === 'aurel_air_p' || move.id === 'aurel_air_k') {
      torsoLean = 14;
      tableX = 48;
      tableY = -48;
      tableAngle = move.id === 'aurel_air_k' ? 1.55 : 0.85;
      bHandX = 36;
      bHandY = -62;
      fHandX = 34;
      fHandY = -52;
      drawWoodArc = true;
    } else if (move.id === 'meja_tabrak') {
      torsoLean = 20;
      hipY = -52;
      tableX = 56;
      tableY = -66;
      tableAngle = 0.1;
      bHandX = 42;
      bHandY = -86;
      fHandX = 44;
      fHandY = -62;
      drawWoodArc = true;
    } else if (move.id === 'meja_putar') {
      torsoLean = 10;
      tableX = 46;
      tableY = -70;
      tableAngle = time * 26;
      bHandX = 34;
      bHandY = -84;
      fHandX = 32;
      fHandY = -66;
      drawWoodArc = true;
    } else if (move.id === 'meja_banting_wave') {
      crouch = true;
      hipY = -38;
      torsoLean = 20;
      tableX = 52;
      tableY = -18;
      tableAngle = Math.PI / 2;
      bHandX = 38;
      bHandY = -30;
      fHandX = 34;
      fHandY = -24;
      drawWoodArc = true;
    } else if (move.id === 'meja_amukan') {
      torsoLean = 16;
      const alt = Math.sin(time * 42) > 0;
      tableX = alt ? 64 : 42;
      tableY = alt ? -68 : -112;
      tableAngle = alt ? 1.45 : -0.65;
      bHandX = alt ? 46 : 32;
      bHandY = alt ? -82 : -104;
      fHandX = alt ? 42 : 28;
      fHandY = alt ? -66 : -88;
      drawSuperAura = true;
      drawWoodArc = true;
    }
  }

  ctx.save();
  ctx.translate(Math.round(f.x * RENDER_SCALE), Math.round(R_FLOOR_Y - f.y * RENDER_SCALE));
  ctx.scale(f.facing * f.scaleX, f.scaleY);

  if (knockdownRot !== 0) {
    ctx.translate(0, -14);
    ctx.rotate(knockdownRot);
    ctx.translate(0, 24);
  }

  if (drawSuperAura) {
    fillPixelOval(ctx, 10, -72, 52, 74, 'rgba(237, 208, 163, 0.28)');
    fillPixelOval(ctx, 10, -72, 60, 82, 'rgba(232, 130, 42, 0.22)');
  }

  const shY = hipY - 36;
  const bShX = torsoLean + 10;
  const fShX = torsoLean - 9;
  const hcx = torsoLean + 3;
  const hcy = shY - (crouch ? 21 : 24);

  // === 1. FLOWING LONG DARK HAIR (behind back!) ===
  const hairSway = Math.sin(time * 4.5 - f.vx * 0.03) * 3.5;
  drawSculptedLimb(ctx, hcx - 6, hcy + 2, hcx - 16 + hairSway, shY + 26, 9.5, 6.2, INK, HAIR, HAIR_HI, '#140c0a');
  drawSculptedLimb(ctx, hcx - 1, hcy + 4, hcx - 9 + hairSway * 0.7, shY + 30, 8.2, 5.2, INK, HAIR, HAIR_HI, '#140c0a');

  // === 2. BACK ARM ===
  drawSculptedLimb(ctx, bShX, shY, bElbowX, bElbowY, 7.0, 5.8, INK, TOP_SH, TOP, '#0c0d12');
  drawSculptedLimb(ctx, bElbowX, bElbowY, bHandX, bHandY, 5.8, 4.8, INK, TOP, TOP_HI, TOP_SH);
  drawClenchedFist(ctx, bHandX, bHandY, 0.88, INK, SKIN, SKIN_HI, SKIN_SH);

  // === 3. BACK LEG (Loose black pants + BAREFOOT like reference!) ===
  drawSculptedLimb(ctx, -6, hipY, bKneeX, bKneeY, 10.2, 8.8, INK, PANTS, PANTS_HI, PANTS_SH);
  drawSculptedLimb(ctx, bKneeX, bKneeY, bFootX, bFootY - 6, 8.6, 7.2, INK, PANTS, PANTS_HI, PANTS_SH);
  // Bare back foot
  fillPixelOval(ctx, bFootX + 3, bFootY - 4, 10, 4.2, INK);
  fillPixelOval(ctx, bFootX + 3, bFootY - 4, 8.2, 3.0, SKIN);
  px(ctx, bFootX + 6, bFootY - 5, 4, 2, SKIN_HI);

  // === 4. FRONT LEG (Loose black pants + BAREFOOT!) ===
  drawSculptedLimb(ctx, 6, hipY, fKneeX, fKneeY, 10.6, 9.2, INK, PANTS, PANTS_HI, PANTS_SH);
  drawSculptedLimb(ctx, fKneeX, fKneeY, fFootX, fFootY - 6, 9.0, 7.6, INK, PANTS, PANTS_HI, PANTS_SH);
  fillPixelOval(ctx, fFootX + 4, fFootY - 4, 10.8, 4.2, INK);
  fillPixelOval(ctx, fFootX + 4, fFootY - 4, 9.0, 3.0, SKIN);
  px(ctx, fFootX + 7, fFootY - 5, 4, 2, SKIN_HI);

  // === 5. TORSO: BLACK LONG-SLEEVE SWEATSHIRT ===
  const tx = torsoLean - 14;
  const ty = shY - 7;
  px(ctx, tx - 2, ty - 2, 32, 46, INK);
  px(ctx, tx, ty, 28, 42, TOP);
  px(ctx, tx, ty, 7, 42, TOP_SH);
  px(ctx, tx + 15, ty + 2, 11, 34, TOP_HI);
  // Ribbed sweatshirt hem cuff
  px(ctx, tx, ty + 36, 28, 6, TOP_SH);
  px(ctx, tx + 2, ty + 37, 24, 2, TOP);

  // === 6. HEAD & EXPRESSIVE FACE (Aurel with long dark hair!) ===
  drawSculptedLimb(ctx, torsoLean + 1, ty + 2, hcx, hcy + 10, 5.2, 4.6, INK, SKIN_SH, SKIN, '#9e6847');
  fillPixelOval(ctx, hcx, hcy, 11.8, 12.8, INK);
  fillPixelOval(ctx, hcx, hcy, 10.4, 11.4, SKIN);
  fillPixelOval(ctx, hcx + 3.5, hcy - 1, 6, 8, SKIN_HI);
  // Soft cheek blush & friendly confident smile!
  px(ctx, hcx + 5, hcy + 3, 3, 1.5, '#e8968a');
  px(ctx, hcx + 3, hcy + 6.5, 5, 1.5, '#8c4a38');
  // Expressive eyes & lashes
  px(ctx, hcx + 2, hcy - 4, 7, 2, HAIR);
  px(ctx, hcx + 3, hcy - 1, 6, 3.5, '#ffffff');
  px(ctx, hcx + 5, hcy - 1, 3.5, 3.5, '#261815');
  px(ctx, hcx + 6, hcy - 1, 1.2, 1.2, '#ffffff');

  // Top hair crown & side framing strands
  fillPixelOval(ctx, hcx - 1, hcy - 8, 12.5, 6.5, INK);
  fillPixelOval(ctx, hcx - 1, hcy - 8, 11, 5.2, HAIR);
  fillPixelOval(ctx, hcx + 2, hcy - 10, 5, 2.2, HAIR_HI);
  // Framing hair lock down left cheek
  drawSculptedLimb(ctx, hcx - 8, hcy - 5, hcx - 10, hcy + 14, 4.5, 3.2, INK, HAIR, HAIR_HI, '#140c0a');

  // === 7. ICONIC FOLDING WOODEN TABLE WEAPON! ===
  drawFoldingTable(ctx, tableX, tableY, tableAngle, isWhiteFlash);

  // === 8. FRONT ARM GRIPPING THE TABLE ===
  drawSculptedLimb(ctx, fShX, shY + 1, fElbowX, fElbowY, 7.6, 6.4, INK, TOP, TOP_HI, TOP_SH);
  drawSculptedLimb(ctx, fElbowX, fElbowY, fHandX, fHandY, 6.4, 5.2, INK, TOP, TOP_HI, TOP_SH);
  drawClenchedFist(ctx, fHandX, fHandY, 0.94, INK, SKIN, SKIN_HI, SKIN_SH);

  // === 9. WOODEN IMPACT MOTION ARC ===
  if (drawWoodArc) {
    if (move?.id === 'meja_angkat' || move?.id === 'aurel_upper') {
      drawLineThick(ctx, 28, -44, 54, -108, 8, '#d6ae77');
      drawLineThick(ctx, 32, -56, 52, -134, 5, '#ffe08a');
      drawLineThick(ctx, 34, -72, 48, -142, 2, '#ffffff');
    } else {
      drawLineThick(ctx, 34, -84, 86, -72, 8, '#e8a248');
      drawLineThick(ctx, 42, -82, 90, -74, 4, '#fff1b8');
      drawLineThick(ctx, 50, -80, 86, -76, 2, '#ffffff');
    }
  }

  ctx.restore();
}

// ===== HIGH-CRAFT SCULPTED PIXEL-ART DIEGO (PENCAK SILAT) =====
function drawDiegoSprite(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  time: number
): void {
  const isWhiteFlash = f.flashTime > 0 && Math.floor(time * 42) % 2 === 0;
  const INK = isWhiteFlash ? '#ffffff' : '#101118';
  const SKIN = isWhiteFlash ? '#ffffff' : '#d29463';
  const SKIN_HI = isWhiteFlash ? '#ffffff' : '#ebb285';
  const SKIN_SH = isWhiteFlash ? '#ffefc4' : '#9c623a';
  const HAIR = isWhiteFlash ? '#ffffff' : '#17161c';
  const HAIR_HI = isWhiteFlash ? '#ffffff' : '#3a3846';
  const GI = isWhiteFlash ? '#ffffff' : '#1f222c';
  const GI_HI = isWhiteFlash ? '#ffffff' : '#3a4052';
  const GI_SH = isWhiteFlash ? '#dce0ea' : '#101219';
  const SASH = isWhiteFlash ? '#ffffff' : '#f26419';
  const SASH_HI = isWhiteFlash ? '#ffffff' : '#ff9933';
  const SASH_SH = isWhiteFlash ? '#ffd6a8' : '#b53a08';

  const move = f.currentMove ? MOVES[f.currentMove] : null;
  const breathe = Math.sin(time * 5.6) * 2.0;
  const walkSin = Math.sin(f.walkCycle);

  // Classic low Pencak Silat kuda-kuda stance!
  let hipY = -54 + breathe;
  let torsoLean = 5;
  let crouch = false;
  let knockdownRot = 0;

  let bFootX = -29;
  let bFootY = 0;
  let fFootX = 28;
  let fFootY = 0;
  let bKneeX = -19;
  let bKneeY = -28;
  let fKneeX = 20;
  let fKneeY = -28;

  // Classic Pencak Silat open-palm front hand + chambered rear fist!
  let bElbowX = 22;
  let bElbowY = -78 + breathe;
  let bHandX = 38;
  let bHandY = -94 + breathe;
  let fElbowX = -4;
  let fElbowY = -70 + breathe;
  let fHandX = 12;
  let fHandY = -82 + breathe;

  let drawChiArc = false;
  let drawKickTrail = false;
  let drawSuperAura = false;

  if (f.state === 'walk_f' || f.state === 'walk_b') {
    bFootX = -24 + walkSin * 16;
    fFootX = 24 - walkSin * 16;
    bFootY = Math.min(0, -Math.cos(f.walkCycle) * 7);
    fFootY = Math.min(0, Math.cos(f.walkCycle) * 7);
    bKneeX = bFootX * 0.6 + 4;
    fKneeX = fFootX * 0.6 + 5;
    hipY = -55 + Math.abs(walkSin) * -3;
    torsoLean = f.state === 'walk_f' ? 8 : 1;
  } else if (f.state === 'crouch' || f.state === 'block_crouch') {
    crouch = true;
    hipY = -34;
    torsoLean = 9;
    bFootX = -25;
    fFootX = 23;
    bKneeX = -20;
    bKneeY = -19;
    fKneeX = 24;
    fKneeY = -21;
    bElbowX = 16;
    bElbowY = -54;
    bHandX = 28;
    bHandY = -66;
    fElbowX = -2;
    fElbowY = -50;
    fHandX = 14;
    fHandY = -62;
  } else if (f.state === 'block' || f.state === 'blockstun') {
    torsoLean = -4;
    bElbowX = 16;
    bElbowY = -80;
    bHandX = 22;
    bHandY = -102;
    fElbowX = 12;
    fElbowY = -72;
    fHandX = 22;
    fHandY = -92;
  } else if (f.state === 'dash_f') {
    torsoLean = 20;
    hipY = -48;
    bFootX = -34;
    fFootX = 26;
    bHandX = 24;
    bHandY = -78;
    fHandX = -8;
    fHandY = -70;
  } else if (f.state === 'dash_b') {
    torsoLean = -10;
    hipY = -52;
    bFootX = -24;
    fFootX = 30;
  } else if (f.state === 'jump') {
    torsoLean = 7;
    bFootX = -18;
    bFootY = -16;
    fFootX = 16;
    fFootY = -26;
    bKneeX = -10;
    bKneeY = -36;
    fKneeX = 22;
    fKneeY = -42;
    bHandX = 32;
    bHandY = -96;
    fHandX = 10;
    fHandY = -84;
  } else if (f.state === 'hitstun') {
    torsoLean = -15;
    hipY = -54;
    bElbowX = -8;
    bElbowY = -80;
    bHandX = -16;
    bHandY = -92;
    fElbowX = 4;
    fElbowY = -68;
    fHandX = 14;
    fHandY = -76;
  } else if (f.state === 'knockdown' || f.state === 'ko') {
    knockdownRot = -Math.PI / 2;
    hipY = -30;
  } else if (f.state === 'victory') {
    // Classic Pencak Silat Hormat / Salam Pendekar!
    torsoLean = 2;
    hipY = -58;
    bFootX = -16;
    fFootX = 16;
    bElbowX = 22;
    bElbowY = -86;
    bHandX = 14;
    bHandY = -104;
    fElbowX = -18;
    fElbowY = -84;
    fHandX = 10;
    fHandY = -102;
  } else if (f.state === 'attack' && move) {
    if (move.id === 'diego_jab') {
      torsoLean = 12;
      fElbowX = 24;
      fElbowY = -86;
      fHandX = 56;
      fHandY = -90;
      bElbowX = 6;
      bElbowY = -78;
      bHandX = 18;
      bHandY = -86;
    } else if (move.id === 'diego_cross') {
      torsoLean = 17;
      bElbowX = 38;
      bElbowY = -88;
      bHandX = 58;
      bHandY = -88;
      fElbowX = -14;
      fElbowY = -72;
      fHandX = -8;
      fHandY = -84;
    } else if (move.id === 'diego_upper' || move.id === 'silat_harimau') {
      torsoLean = 9;
      hipY = move.id === 'silat_harimau' ? -68 : -62;
      bElbowX = 24;
      bElbowY = -100;
      bHandX = 36;
      bHandY = move.id === 'silat_harimau' ? -144 : -128;
      fElbowX = -14;
      fElbowY = -74;
      fHandX = -8;
      fHandY = -84;
      if (move.id === 'silat_harimau') {
        fKneeX = 26;
        fKneeY = -52;
        fFootX = 22;
        fFootY = -26;
      }
      drawChiArc = true;
    } else if (move.id === 'diego_kick') {
      torsoLean = -8;
      fKneeX = 32;
      fKneeY = -62;
      fFootX = 64;
      fFootY = -62;
      bHandX = 14;
      bHandY = -88;
      fHandX = -10;
      fHandY = -76;
      drawKickTrail = true;
    } else if (move.id === 'diego_roundhouse') {
      // Iconic horizontal Tendangan T!
      torsoLean = -18;
      hipY = -60;
      fKneeX = 34;
      fKneeY = -68;
      fFootX = 72;
      fFootY = -76;
      bHandX = -16;
      bHandY = -86;
      fHandX = -20;
      fHandY = -74;
      drawKickTrail = true;
      drawChiArc = true;
    } else if (move.id === 'diego_sweep') {
      crouch = true;
      hipY = -30;
      torsoLean = -14;
      fKneeX = 32;
      fKneeY = -18;
      fFootX = 66;
      fFootY = -6;
      bHandX = -14;
      bHandY = -42;
      fHandX = -6;
      fHandY = -36;
      drawKickTrail = true;
    } else if (move.id === 'diego_air_p') {
      torsoLean = 12;
      fElbowX = 22;
      fElbowY = -68;
      fHandX = 50;
      fHandY = -64;
      bFootX = -18;
      bFootY = -18;
      fFootX = 18;
      fFootY = -24;
    } else if (move.id === 'diego_air_k') {
      torsoLean = -14;
      fKneeX = 28;
      fKneeY = -46;
      fFootX = 62;
      fFootY = -42;
      bFootX = -22;
      bFootY = -30;
      drawKickTrail = true;
    } else if (move.id === 'silat_terkam') {
      torsoLean = -12;
      hipY = -58;
      fKneeX = 36;
      fKneeY = -58;
      fFootX = 70;
      fFootY = -60;
      bFootX = -30;
      bFootY = -22;
      drawKickTrail = true;
      drawChiArc = true;
    } else if (move.id === 'silat_tapak') {
      torsoLean = 16;
      const alt = Math.sin(time * 54) > 0;
      fElbowX = alt ? 30 : 10;
      fElbowY = -86;
      fHandX = alt ? 60 : 28;
      fHandY = alt ? -92 : -80;
      bElbowX = alt ? 10 : 32;
      bElbowY = -84;
      bHandX = alt ? 26 : 62;
      bHandY = alt ? -78 : -90;
      drawChiArc = true;
    } else if (move.id === 'silat_tenaga_dalam') {
      torsoLean = 14;
      fElbowX = 24;
      fElbowY = -80;
      fHandX = 48;
      fHandY = -82;
      bElbowX = 26;
      bElbowY = -86;
      bHandX = 46;
      bHandY = -88;
      drawChiArc = true;
    } else if (move.id === 'silat_pendekar') {
      torsoLean = 17;
      const alt = Math.sin(time * 58) > 0;
      fElbowX = alt ? 32 : 12;
      fElbowY = -90;
      fHandX = alt ? 68 : 30;
      fHandY = alt ? -96 : -76;
      bElbowX = alt ? 14 : 32;
      bElbowY = -82;
      bHandX = alt ? 28 : 66;
      bHandY = alt ? -76 : -94;
      drawSuperAura = true;
      drawChiArc = true;
    }
  }

  ctx.save();
  ctx.translate(Math.round(f.x * RENDER_SCALE), Math.round(R_FLOOR_Y - f.y * RENDER_SCALE));
  ctx.scale(f.facing * f.scaleX, f.scaleY);

  if (knockdownRot !== 0) {
    ctx.translate(0, -14);
    ctx.rotate(knockdownRot);
    ctx.translate(0, 24);
  }

  if (drawSuperAura) {
    fillPixelOval(ctx, 4, -70, 48, 72, 'rgba(255, 140, 26, 0.3)');
    fillPixelOval(ctx, 4, -70, 56, 80, 'rgba(242, 100, 25, 0.2)');
  }

  const shY = hipY - 38;
  const bShX = torsoLean + 12;
  const fShX = torsoLean - 10;

  // === 1. BACK ARM (Long-sleeve black baju silat + open palm) ===
  drawSculptedLimb(ctx, bShX, shY, bElbowX, bElbowY, 8.2, 7.0, INK, GI_SH, GI, '#090a0f');
  drawSculptedLimb(ctx, bElbowX, bElbowY, bHandX, bHandY, 6.8, 5.4, INK, GI, GI_HI, GI_SH);
  drawOpenPalm(ctx, bHandX, bHandY, 1.04, INK, SKIN, SKIN_HI, SKIN_SH);

  // === 2. BACK LEG (Wide black celana silat + BAREFOOT!) ===
  drawSculptedLimb(ctx, -6, hipY, bKneeX, bKneeY, 11.2, 9.2, INK, GI, GI_HI, GI_SH);
  drawSculptedLimb(ctx, bKneeX, bKneeY, bFootX, bFootY - 6, 9.0, 7.2, INK, GI, GI_HI, GI_SH);
  fillPixelOval(ctx, bFootX + 3, bFootY - 4, 10.6, 4.4, INK);
  fillPixelOval(ctx, bFootX + 3, bFootY - 4, 8.8, 3.2, SKIN);
  px(ctx, bFootX + 6, bFootY - 5, 4, 2, SKIN_HI);

  // === 3. FRONT LEG (Wide black celana silat + BAREFOOT!) ===
  drawSculptedLimb(ctx, 6, hipY, fKneeX, fKneeY, 11.6, 9.6, INK, GI, GI_HI, GI_SH);
  drawSculptedLimb(ctx, fKneeX, fKneeY, fFootX, fFootY - 6, 9.4, 7.6, INK, GI, GI_HI, GI_SH);
  fillPixelOval(ctx, fFootX + 4, fFootY - 4, 11.2, 4.4, INK);
  fillPixelOval(ctx, fFootX + 4, fFootY - 4, 9.4, 3.2, SKIN);
  px(ctx, fFootX + 7, fFootY - 5, 4, 2, SKIN_HI);

  // === 4. TORSO: CLASSIC ALL-BLACK BAJU SILAT ===
  const tx = torsoLean - 16;
  const ty = shY - 8;
  px(ctx, tx - 2, ty - 2, 36, 26, INK);
  px(ctx, tx, ty + 22, 32, 26, INK);
  px(ctx, tx - 2, ty + 42, 36, 15, INK);

  px(ctx, tx, ty, 32, 24, GI);
  px(ctx, tx + 2, ty + 22, 28, 24, GI);
  px(ctx, tx, ty + 42, 32, 13, GI);
  px(ctx, tx, ty, 8, 24, GI_SH);
  px(ctx, tx + 2, ty + 22, 6, 24, GI_SH);
  px(ctx, tx + 17, ty + 2, 13, 20, GI_HI);
  // Mandarin silat collar & front frog-button seam
  px(ctx, tx + 11, ty - 2, 13, 6, INK);
  px(ctx, tx + 12, ty - 1, 11, 4, GI_HI);
  px(ctx, tx + 16, ty + 4, 2, 24, GI_SH);
  px(ctx, tx + 14, ty + 8, 6, 1.5, GI_HI);
  px(ctx, tx + 14, ty + 15, 6, 1.5, GI_HI);

  // === 5. ICONIC BRIGHT ORANGE PENCAK SILAT SASH (SABUK ORANYE) + TASSELS! ===
  const beltY = hipY - 12;
  px(ctx, tx - 2, beltY - 1, 36, 10, INK);
  px(ctx, tx - 1, beltY, 34, 8, SASH);
  px(ctx, tx + 1, beltY + 1, 30, 2.5, SASH_HI);
  px(ctx, tx - 1, beltY + 6, 34, 2, SASH_SH);
  // Front-side cloth knot
  px(ctx, tx + 17, beltY - 2, 9, 11, INK);
  px(ctx, tx + 18, beltY - 1, 7, 9, SASH);
  px(ctx, tx + 19, beltY, 4, 3, SASH_HI);
  // Two flowing tasseled orange sash ends!
  const sway = Math.round(Math.sin(time * 7.5 - f.vx * 0.045) * 4.5 - Math.sign(f.vx) * 3.5);
  drawSculptedLimb(ctx, tx + 19, beltY + 7, tx + 14 + sway, beltY + 34, 4.0, 3.2, INK, SASH, SASH_HI, SASH_SH);
  drawSculptedLimb(ctx, tx + 23, beltY + 7, tx + 27 + sway, beltY + 30, 3.8, 3.0, INK, SASH, SASH_HI, SASH_SH);
  // Subtle golden fringe tassels at ends
  px(ctx, tx + 11 + sway, beltY + 34, 6, 3, SASH_HI);
  px(ctx, tx + 24 + sway, beltY + 30, 6, 3, SASH_HI);

  // === 6. HEAD & SLEEK FADED HAIR (Matching Diego reference!) ===
  const hcx = torsoLean + 4;
  const hcy = ty - (crouch ? 15 : 18);
  drawSculptedLimb(ctx, torsoLean + 2, ty + 2, hcx - 1, hcy + 11, 6.0, 5.2, INK, SKIN_SH, SKIN, '#7a492a');

  fillPixelOval(ctx, hcx, hcy, 12.2, 13.2, INK);
  px(ctx, hcx - 2, hcy + 7, 13, 7.5, INK);
  fillPixelOval(ctx, hcx, hcy, 10.8, 11.8, SKIN);
  px(ctx, hcx - 1, hcy + 6, 11, 6.6, SKIN);
  fillPixelOval(ctx, hcx + 4, hcy - 1, 6, 8.2, SKIN_HI);
  px(ctx, hcx - 4, hcy + 9, 10, 2.5, SKIN_SH);
  // Clean faded sideburn + ear
  px(ctx, hcx - 9, hcy - 3, 5, 8, '#544036');
  fillPixelOval(ctx, hcx - 8, hcy + 3, 2.6, 3.6, SKIN);

  // Focused fierce warrior brows & eyes
  px(ctx, hcx + 2, hcy - 4, 8, 2.4, HAIR);
  px(ctx, hcx + 3, hcy - 1, 6, 3, '#ffffff');
  px(ctx, hcx + 5, hcy - 1, 3, 3, '#171412');
  px(ctx, hcx + 6, hcy - 1, 1, 1, '#ffffff');
  px(ctx, hcx + 10, hcy + 1, 2.8, 4, SKIN_HI);
  px(ctx, hcx + 4, hcy + 8, 5, 1.5, '#6e3824');

  // Sleek swept-back dark hair crown
  fillPixelOval(ctx, hcx - 1, hcy - 11, 12.5, 6.2, INK);
  fillPixelOval(ctx, hcx - 1, hcy - 11, 11, 5.0, HAIR);
  px(ctx, hcx + 3, hcy - 15, 9, 4, HAIR);
  fillPixelOval(ctx, hcx + 2, hcy - 13, 5.5, 2.0, HAIR_HI);

  // === 7. FRONT ARM + SILAT SLEEVE ===
  drawSculptedLimb(ctx, fShX, shY + 1, fElbowX, fElbowY, 8.4, 7.2, INK, GI, GI_HI, GI_SH);
  drawSculptedLimb(ctx, fElbowX, fElbowY, fHandX, fHandY, 7.0, 5.6, INK, GI, GI_HI, GI_SH);
  drawClenchedFist(ctx, fHandX, fHandY, 1.02, INK, SKIN, SKIN_HI, SKIN_SH);

  // === 8. BLAZING ORANGE PENCAK SILAT CHI TRAILS ===
  if (drawChiArc) {
    if (move?.id === 'silat_harimau' || move?.id === 'diego_upper') {
      drawLineThick(ctx, 22, -40, 44, -96, 9, '#f26419');
      drawLineThick(ctx, 25, -50, 44, -124, 6, '#ffb703');
      drawLineThick(ctx, 27, -66, 40, -142, 3, '#fff7cc');
    } else {
      drawLineThick(ctx, 28, -82, 74, -90, 7, '#f26419');
      drawLineThick(ctx, 34, -84, 78, -86, 4, '#ffb703');
      drawLineThick(ctx, 42, -85, 74, -85, 2, '#ffffff');
    }
  }
  if (drawKickTrail) {
    drawLineThick(ctx, 22, fFootY + 6, fFootX + 14, fFootY - 10, 6, 'rgba(255, 160, 40, 0.85)');
    drawLineThick(ctx, 28, fFootY + 2, fFootX + 12, fFootY - 8, 2, '#fff5cc');
  }

  ctx.restore();
}

function drawPlayerCharacterSprite(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  time: number
): void {
  switch (f.character) {
    case 'rifky':
      drawRifkySprite(ctx, f, time);
      return;
    case 'aurel':
      drawAurelSprite(ctx, f, time);
      return;
    case 'diego':
      drawDiegoSprite(ctx, f, time);
      return;
    default:
      drawNuzulSprite(ctx, f, time);
  }
}

function drawProjectiles(ctx: CanvasRenderingContext2D, state: GameState): void {
  const S = RENDER_SCALE;
  for (const p of state.projectiles) {
    if (!p.active) continue;
    const pxPos = p.x * S;
    const pyPos = R_FLOOR_Y - p.y * S;
    const pulse = Math.sin(state.elapsedTime * 28) * 2.5;
    if (p.kind === 'fireball') {
      fillPixelOval(ctx, pxPos, pyPos, 20 + pulse * 0.4, 14 + pulse * 0.3, '#d92626');
      fillPixelOval(ctx, pxPos + 2, pyPos, 15, 10, '#ff7b1a');
      fillPixelOval(ctx, pxPos + 4, pyPos, 10, 6.5, '#ffd43b');
      fillPixelOval(ctx, pxPos + 5, pyPos, 5.5, 3.5, '#ffffff');
    } else if (p.kind === 'pbb_wave') {
      // Crisp Red-White Paskibra Command Wave!
      const dir = p.vx >= 0 ? 1 : -1;
      fillPixelOval(ctx, pxPos, pyPos, 22 + pulse * 0.4, 16 + pulse * 0.3, '#d62828');
      fillPixelOval(ctx, pxPos + dir * 3, pyPos - 2, 16, 8, '#ffffff');
      fillPixelOval(ctx, pxPos + dir * 3, pyPos + 4, 16, 7, '#d62828');
      fillPixelOval(ctx, pxPos + dir * 6, pyPos, 7, 4, '#ffd43b');
    } else if (p.kind === 'table_wave') {
      // Ground-skimming wooden shockwave crest!
      fillPixelOval(ctx, pxPos, pyPos + 4, 24 + pulse * 0.5, 14, '#7d5228');
      fillPixelOval(ctx, pxPos, pyPos + 1, 19, 11, '#d6ae77');
      fillPixelOval(ctx, pxPos + 2, pyPos - 2, 12, 7, '#f5dec0');
      px(ctx, pxPos - 10, pyPos - 10, 6, 4, '#b88346');
      px(ctx, pxPos + 4, pyPos - 12, 5, 4, '#edd0a3');
    } else if (p.kind === 'chi_wave') {
      // Blazing Orange Pencak Silat Tenaga Dalam palm wave!
      const dir = p.vx >= 0 ? 1 : -1;
      fillPixelOval(ctx, pxPos, pyPos, 21 + pulse * 0.4, 15 + pulse * 0.3, '#f26419');
      fillPixelOval(ctx, pxPos + dir * 3, pyPos, 15, 11, '#ff9f1c');
      fillPixelOval(ctx, pxPos + dir * 5, pyPos, 9, 6.5, '#ffe066');
      fillPixelOval(ctx, pxPos + dir * 7, pyPos, 4.5, 3, '#ffffff');
    } else {
      fillPixelOval(ctx, pxPos, pyPos, 22 + pulse * 0.4, 15 + pulse * 0.3, '#0c0814');
      fillPixelOval(ctx, pxPos - 2, pyPos, 16, 11, '#8b1224');
      fillPixelOval(ctx, pxPos - 3, pyPos, 10, 6.5, '#ff2a3c');
      fillPixelOval(ctx, pxPos - 4, pyPos, 4.5, 3, '#ffccd5');
    }
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, state: GameState): void {
  const S = RENDER_SCALE;
  for (const p of state.particles) {
    if (!p.active) continue;
    const ratio = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = ratio;
    const pxPos = p.x * S;
    const pyPos = R_FLOOR_Y - p.y * S;
    const sz = Math.max(2, Math.round(p.size * S * (p.kind === 'shadow' ? 0.8 + (1 - ratio) * 0.8 : ratio + 0.3)));
    if (p.kind === 'spark') {
      px(ctx, pxPos - sz, pyPos - 1, sz * 2 + 1, 3, p.color);
      px(ctx, pxPos - 1, pyPos - sz, 3, sz * 2 + 1, p.color);
    } else {
      px(ctx, pxPos - sz / 2, pyPos - sz / 2, sz, sz, p.color);
    }
  }
  ctx.globalAlpha = 1;
}

function drawFloatingTexts(ctx: CanvasRenderingContext2D, state: GameState): void {
  const S = RENDER_SCALE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const t of state.floatingTexts) {
    if (!t.active) continue;
    const ratio = Math.max(0, t.life / t.maxLife);
    ctx.globalAlpha = Math.min(1, ratio * 1.6);
    const size = Math.round(12 * t.scale);
    ctx.font = `bold ${size}px "Press Start 2P", monospace`;
    const pxPos = Math.round(t.x * S);
    const pyPos = Math.round(R_FLOOR_Y - t.y * S);
    ctx.fillStyle = '#14182b';
    ctx.fillText(t.text, pxPos + 2, pyPos + 2);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, pxPos, pyPos);
  }
  ctx.globalAlpha = 1;
}

export function renderGameFrame(ctx: CanvasRenderingContext2D, state: GameState): void {
  ctx.imageSmoothingEnabled = false;
  ctx.save();

  const sx = Math.round(state.shakeX * RENDER_SCALE);
  const sy = Math.round(state.shakeY * RENDER_SCALE);
  ctx.translate(sx, sy);

  const visualDiff: DifficultyId =
    state.mode === 'endless' ? getEndlessWaveConfig(state.endlessWave).id : state.difficulty;

  // 1. Pre-rendered Warnet background scaled cleanly 1.5x with nearest-neighbor crispness
  const bg = getStageCanvas(visualDiff);
  ctx.drawImage(bg, 0, 0, RENDER_WIDTH, RENDER_HEIGHT);

  // 2. Animated spectators & screen flicker
  const hype = state.phase === 'ko' || state.nuzul.comboCount >= 3 || state.jaki.hp < state.jaki.maxHp * 0.35 ? 1 : 0;
  drawAnimatedSpectators(ctx, state.elapsedTime, hype);

  // 3. Super Freeze cinematic speed-lines
  if (state.superFreezeTimer > 0) {
    ctx.fillStyle = state.superFreezeOwner === 'nuzul' ? 'rgba(20, 12, 34, 0.56)' : 'rgba(42, 6, 16, 0.62)';
    ctx.fillRect(-16, -16, RENDER_WIDTH + 32, RENDER_HEIGHT + 32);
    const owner = state.superFreezeOwner === 'nuzul' ? state.nuzul : state.jaki;
    ctx.strokeStyle =
      state.superFreezeOwner === 'nuzul'
        ? state.playerCharacter === 'rifky'
          ? '#ff595e'
          : state.playerCharacter === 'aurel'
            ? '#edd0a3'
            : state.playerCharacter === 'diego'
              ? '#ff8811'
              : '#ffd43b'
        : '#ff334b';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + state.elapsedTime * 12;
      ctx.beginPath();
      ctx.moveTo(owner.x * RENDER_SCALE + Math.cos(a) * 55, R_FLOOR_Y - owner.y * RENDER_SCALE - 68 + Math.sin(a) * 55);
      ctx.lineTo(owner.x * RENDER_SCALE + Math.cos(a) * 380, R_FLOOR_Y - owner.y * RENDER_SCALE - 68 + Math.sin(a) * 380);
      ctx.stroke();
    }
  }

  // 4. Floor contact shadows
  for (const f of [state.nuzul, state.jaki]) {
    const scale = Math.max(0.45, 1 - f.y / 140);
    fillPixelOval(
      ctx,
      f.x * RENDER_SCALE,
      R_FLOOR_Y + 2,
      36 * scale,
      6.5 * scale,
      'rgba(22, 16, 12, 0.38)'
    );
  }

  // 5. High-craft sculpted pixel fighters (attacker layered in front)
  if (state.nuzul.state === 'attack') {
    drawJakiSprite(ctx, state.jaki, visualDiff, state.elapsedTime);
    drawPlayerCharacterSprite(ctx, state.nuzul, state.elapsedTime);
  } else {
    drawPlayerCharacterSprite(ctx, state.nuzul, state.elapsedTime);
    drawJakiSprite(ctx, state.jaki, visualDiff, state.elapsedTime);
  }

  // 6. Projectiles, pooled particles, floating damage popups
  drawProjectiles(ctx, state);
  drawParticles(ctx, state);
  drawFloatingTexts(ctx, state);

  // 7. Critical low-HP edge pulse
  if (state.screen === 'playing' && state.nuzul.hp > 0 && state.nuzul.hp <= state.nuzul.maxHp * 0.25) {
    const pulse = 0.14 + 0.1 * Math.sin(state.elapsedTime * 8);
    ctx.strokeStyle = `rgba(217, 38, 38, ${pulse})`;
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT);
  }

  ctx.restore();
}

// ===== HIGH-DETAIL 48x48 PIXEL ART PORTRAITS FOR HUD & CHARACTER SELECT =====
export function createPortraitDataUrl(fighter: PlayerCharacterId | 'jaki'): string {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  if (fighter === 'nuzul') {
    px(ctx, 0, 0, 48, 48, '#2d3b54');
    px(ctx, 0, 0, 48, 12, '#3d5070');

    fillPixelOval(ctx, 21, 46, 20, 12, '#141118');
    fillPixelOval(ctx, 21, 47, 18, 10, '#be2222');
    for (let bx = 7; bx < 35; bx += 7) {
      px(ctx, bx + 1, 39, 2, 2, '#f7ebd2');
      px(ctx, bx, 41, 1, 2, '#f7ebd2');
      px(ctx, bx + 3, 41, 1, 2, '#f7ebd2');
      px(ctx, bx + 1, 43, 2, 2, '#f7ebd2');
    }
    px(ctx, 15, 31, 12, 9, '#995e38');
    px(ctx, 18, 34, 8, 7, '#cf8f5f');

    fillPixelOval(ctx, 25, 22, 13, 14, '#141118');
    px(ctx, 22, 27, 13, 8, '#141118');
    fillPixelOval(ctx, 25, 22, 11.5, 12.5, '#cf8f5f');
    px(ctx, 23, 27, 11, 7, '#cf8f5f');
    fillPixelOval(ctx, 29, 21, 7, 9, '#e8ac7d');
    px(ctx, 14, 19, 4, 8, '#5a3f30');
    fillPixelOval(ctx, 15, 24, 3, 4, '#cf8f5f');
    px(ctx, 14, 24, 2, 2, '#995e38');

    px(ctx, 24, 18, 8, 2.5, '#1a1514');
    px(ctx, 34, 18, 5, 2.5, '#1a1514');
    px(ctx, 25, 21, 5, 3, '#ffffff');
    px(ctx, 27, 21, 3, 3, '#171412');
    px(ctx, 28, 21, 1, 1, '#ffffff');
    px(ctx, 35, 21, 3, 3, '#171412');
    px(ctx, 34, 23, 3, 4, '#e8ac7d');
    px(ctx, 27, 29, 6, 1.5, '#6e3824');

    const puffs = [
      { x: 15, y: 12, r: 5 },
      { x: 20, y: 9, r: 6 },
      { x: 27, y: 8, r: 6.2 },
      { x: 33, y: 10, r: 5.5 },
      { x: 36, y: 14, r: 3.8 },
      { x: 13, y: 16, r: 4 },
    ];
    for (const p of puffs) fillPixelOval(ctx, p.x, p.y, p.r + 1.3, p.r + 1, '#141118');
    for (const p of puffs) fillPixelOval(ctx, p.x, p.y, p.r, p.r * 0.88, '#1a1514');
    fillPixelOval(ctx, 21, 8, 3, 2, '#3d2e29');
    fillPixelOval(ctx, 28, 7, 3.5, 2, '#3d2e29');
    fillPixelOval(ctx, 33, 10, 2.4, 1.6, '#3d2e29');
  } else if (fighter === 'rifky') {
    // Crisp patriotic sky backdrop
    px(ctx, 0, 0, 48, 48, '#29486b');
    px(ctx, 0, 0, 48, 12, '#3a6694');

    // White Paskibra shoulders + green/gold epaulets + red ascot!
    fillPixelOval(ctx, 22, 46, 21, 12, '#141118');
    fillPixelOval(ctx, 22, 47, 19, 10, '#f0f3f8');
    px(ctx, 6, 39, 9, 4, '#1e9e4a');
    px(ctx, 6, 39, 2, 4, '#ffd43b');
    px(ctx, 31, 39, 9, 4, '#1e9e4a');
    px(ctx, 38, 39, 2, 4, '#ffd43b');
    // Red ascot collar
    px(ctx, 18, 36, 11, 10, '#d62828');
    px(ctx, 18, 36, 4, 10, '#921414');
    px(ctx, 16, 32, 11, 7, '#945b36');

    // Head
    fillPixelOval(ctx, 25, 24, 12.5, 13, '#141118');
    fillPixelOval(ctx, 25, 24, 11, 11.5, '#c9895a');
    fillPixelOval(ctx, 29, 23, 6.5, 8.5, '#e4a778');
    px(ctx, 14, 21, 4, 7, '#181414');
    fillPixelOval(ctx, 15, 25, 2.8, 3.6, '#c9895a');

    // Focused brows & eyes
    px(ctx, 24, 20, 8, 2.5, '#181414');
    px(ctx, 33, 20, 5, 2.5, '#181414');
    px(ctx, 25, 23, 5, 3, '#ffffff');
    px(ctx, 27, 23, 3, 3, '#171412');
    px(ctx, 34, 23, 3, 3, '#171412');
    px(ctx, 27, 30, 5.5, 1.5, '#6e3824');

    // Black Peci + Gold Garuda emblem!
    px(ctx, 12, 6, 25, 13, '#141118');
    px(ctx, 14, 7, 21, 11, '#181a24');
    px(ctx, 15, 8, 19, 3, '#343a4f');
    px(ctx, 29, 10, 5, 5, '#ffd43b');
    px(ctx, 30, 11, 3, 3, '#e09f1f');
  } else if (fighter === 'aurel') {
    // Warm sunlit indoor backdrop
    px(ctx, 0, 0, 48, 48, '#546b82');
    px(ctx, 0, 0, 48, 12, '#6d88a3');

    // Back hair curtain
    fillPixelOval(ctx, 21, 26, 17, 20, '#141118');
    fillPixelOval(ctx, 21, 26, 15.5, 18.5, '#251916');

    // Black sweatshirt shoulders
    fillPixelOval(ctx, 21, 47, 19, 11, '#141118');
    fillPixelOval(ctx, 21, 47, 17, 9, '#232632');
    px(ctx, 17, 33, 9, 8, '#b87d58');

    // Face
    fillPixelOval(ctx, 25, 22, 12, 13, '#141118');
    fillPixelOval(ctx, 25, 22, 10.6, 11.6, '#e2a982');
    fillPixelOval(ctx, 28, 21, 6.2, 8.2, '#f5c7a6');
    // Eyes, blush & confident smile
    px(ctx, 23, 19, 6, 1.8, '#251916');
    px(ctx, 31, 19, 5, 1.8, '#251916');
    px(ctx, 23, 21, 5, 3.5, '#ffffff');
    px(ctx, 25, 21, 3.2, 3.5, '#261815');
    px(ctx, 26, 21, 1, 1, '#ffffff');
    px(ctx, 32, 21, 3, 3.5, '#261815');
    px(ctx, 23, 26, 3, 1.5, '#e8968a');
    px(ctx, 26, 28, 5, 1.5, '#8c4a38');

    // Top hair & side bangs
    fillPixelOval(ctx, 23, 11, 14, 7, '#141118');
    fillPixelOval(ctx, 23, 11, 12.5, 5.5, '#251916');
    fillPixelOval(ctx, 25, 9, 6, 2.2, '#4d362f');
    px(ctx, 11, 14, 5, 24, '#251916');
    px(ctx, 12, 16, 2, 18, '#4d362f');

    // Corner of her iconic wooden folding table peeking in front (just like reference!)
    px(ctx, 36, 28, 12, 20, '#141118');
    px(ctx, 38, 30, 10, 18, '#d6ae77');
    px(ctx, 39, 31, 3, 16, '#edd0a3');
    px(ctx, 43, 35, 3, 10, '#232630');
  } else if (fighter === 'diego') {
    // Sunset silat rooftop backdrop
    px(ctx, 0, 0, 48, 48, '#4c4654');
    px(ctx, 0, 0, 48, 14, '#70585e');

    // Black baju silat + orange accent stripe
    fillPixelOval(ctx, 22, 46, 20, 12, '#101118');
    fillPixelOval(ctx, 22, 47, 18, 10, '#1f222c');
    px(ctx, 14, 37, 16, 3, '#3a4052');
    px(ctx, 16, 44, 16, 4, '#f26419'); // hint of iconic orange sash!
    px(ctx, 15, 31, 12, 8, '#9c623a');

    // Sculpted head
    fillPixelOval(ctx, 25, 22, 12.5, 13.5, '#101118');
    fillPixelOval(ctx, 25, 22, 11, 12, '#d29463');
    fillPixelOval(ctx, 29, 21, 6.5, 8.5, '#ebb285');
    px(ctx, 14, 18, 4, 8, '#544036'); // faded side
    fillPixelOval(ctx, 15, 24, 2.8, 3.6, '#d29463');

    // Sharp silat warrior brows & eyes
    px(ctx, 24, 18, 8, 2.5, '#17161c');
    px(ctx, 34, 18, 5, 2.5, '#17161c');
    px(ctx, 25, 21, 5, 3, '#ffffff');
    px(ctx, 27, 21, 3, 3, '#171412');
    px(ctx, 35, 21, 3, 3, '#171412');
    px(ctx, 27, 29, 5.5, 1.5, '#6e3824');

    // Sleek swept-back hair
    fillPixelOval(ctx, 24, 11, 13, 6.5, '#101118');
    fillPixelOval(ctx, 24, 11, 11.5, 5.2, '#17161c');
    px(ctx, 27, 7, 10, 4, '#17161c');
    fillPixelOval(ctx, 26, 9, 5.5, 2, '#3a3846');
  } else {
    // Jaki portrait
    px(ctx, 0, 0, 48, 48, '#1c2136');
    px(ctx, 0, 0, 48, 14, '#272f4d');

    fillPixelOval(ctx, 28, 46, 22, 13, '#2b314a');
    fillPixelOval(ctx, 28, 47, 20, 11, '#07070c');
    fillPixelOval(ctx, 22, 42, 8, 4, '#181c2c');

    px(ctx, 20, 30, 15, 10, '#07070c');
    fillPixelOval(ctx, 23, 21, 13, 14.5, '#2b314a');
    fillPixelOval(ctx, 23, 21, 11.5, 13, '#07070c');
    fillPixelOval(ctx, 26, 13, 7, 3.5, '#1b1f33');

    fillPixelOval(ctx, 19, 21, 11, 5, 'rgba(255, 28, 44, 0.36)');
    px(ctx, 13, 20, 6, 2.5, '#ff1e2e');
    px(ctx, 15, 20, 2, 1, '#ffffff');
    px(ctx, 22, 19, 7, 2.5, '#ff1e2e');
    px(ctx, 24, 19, 2, 1, '#ffffff');
  }

  return c.toDataURL('image/png');
}
