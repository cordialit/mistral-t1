// Gemfall – Rendering 2026: handgezeichnete 16x16-Pixel-Sprites mit Outline/Shading,
// Animations-Frames, Parallax-Hintergrund und scrollender Kamera. Reine Zeichenlogik.
import { T, ROCK_FALLEND } from "./engine.js";

export const CELL = 16;        // logische Zellgröße
export const SCALE = 3;        // Zoomfaktor auf dem Canvas
export const VIEW_W = 20;      // sichtbare Zellen horizontal
export const VIEW_H = 12;      // sichtbare Zellen vertikal

// ---------- Sprite-Definitionen (16x16 Pixel-Maps) ----------

const PAL_PLAYER = {
  o: "#12122e", H: "#ffd75a", h: "#d9a521", L: "#fff8d0",
  F: "#ffcf9e", E: "#12122e", B: "#5a8fec", b: "#3a5fb8",
  A: "#ffcf9e", P: "#2e4a8a", S: "#8a5a3a", s: "#5f3d26",
};
const SPR_PLAYER_IDLE = [
  "................",
  "....oooooo......",
  "...ohHHHHho.....",
  "...ohLHHHho.....",
  "...ohHHHHho.....",
  "....oFFFFo......",
  "....oFEFFo......",
  "....oFFFFo......",
  "...obBBBBbo.....",
  "..obBBBBBBbo....",
  "..oAAoBBBoAAo...",
  "....oBBBBbo.....",
  "....oPPPPo......",
  "....oP..Po......",
  "....oP..Po......",
  "...osS..Sso.....",
];
const SPR_PLAYER_WALK1 = SPR_PLAYER_IDLE.slice(0, 13).concat([
  "...oP...Po......",
  "...oP..Po.......",
  "..osS...Sso.....",
]);
const SPR_PLAYER_WALK2 = SPR_PLAYER_IDLE.slice(0, 13).concat([
  "....oP..Po......",
  ".....oP...Po....",
  "....osS..Sso....",
]);
const SPR_PLAYER_DIG = SPR_PLAYER_IDLE.slice(0, 9).concat([
  "..obBBBBbo......",
  "..oAobBBBo......",
  ".ooA.oBBBo......",
  "....oBBBBbo.....",
  "....oPPPPo......",
  "...oP...Po......",
  "...oP..Po.......",
  "..osS...Sso.....",
]);

const PAL_FIREFLY = { o: "#12122e", W: "#ffd75a", w: "#e8b23a", B: "#ff6b81", b: "#d94a60", E: "#12122e", G: "#fff3b0" };
const SPR_FIREFLY_A = [
  "................",
  "..oo........oo..",
  ".oWWoo....ooWWo.",
  "..oWWooooooWWo..",
  "...oWWBBBBWWo...",
  "....oBBBBBBbo...",
  ".....oBBBBbo....",
  ".....oBEEBo.....",
  "......oBBo......",
  "......oGGo......",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
];
const SPR_FIREFLY_B = [
  "................",
  "................",
  "................",
  "................",
  "..ooooBBBBoooo..",
  ".oWWooBBBBooWWo.",
  "..ooooBBBBoooo..",
  ".....oBBBBbo....",
  ".....oBEEBo.....",
  "......oBBo......",
  "......oGGo......",
  "................",
  "................",
  "................",
  "................",
  "................",
];

const PAL_BUTTERFLY = { o: "#12122e", V: "#9d7bff", v: "#7a5ad8", W: "#e8e8ff", B: "#5a3da8" };
const SPR_BUTTERFLY_A = [
  "................",
  "................",
  "..ooVVoo..ooVV..",
  ".oVVWWVoVVWWVVo.",
  ".oVVVVooooVVVVo.",
  "..oVVVoBBoVVVo..",
  "...oVVBBBBVVo...",
  "....oBBBBBB.....",
  ".....oBBBB......",
  "......oBBo......",
  ".......oo.......",
  "................",
  "................",
  "................",
  "................",
  "................",
];
const SPR_BUTTERFLY_B = [
  "................",
  "................",
  "................",
  "................",
  "..ooVoo..ooVoo..",
  ".oVWVo....oVWVo.",
  ".oVVVoBBooVVVo..",
  "..oVVoBBBBVVo...",
  "....oBBBBBB.....",
  ".....oBBBB......",
  "......oBBo......",
  ".......oo.......",
  "................",
  "................",
  "................",
  "................",
];

const PAL_ROCK = { o: "#12122e", G: "#8a8aa8", H: "#c8c8e8", d: "#5f5f7d", c: "#45455f" };
const SPR_ROCK = [
  "................",
  "....oooooooo....",
  "..ooGGGGGGGGo...",
  ".oGGGHHHGGGGGo..",
  "oGGHHHHGGGGGGGo.",
  "oGGGGGGGGGGGGGGo",
  "oGcGGGGGGGGcGGGo",
  "oGGGGGGGGGGGGGGo",
  "oGGGGdGGGGdGGGGo",
  ".oGGGGGGGGGGGGo.",
  ".oGGddGGGGddGGo.",
  "..ooGGGGGGGGo...",
  "...oooooooo.....",
  "................",
  "................",
  "................",
];

const PAL_GEM = { o: "#12122e", C: "#4fd8ff", L: "#bff3ff", D: "#2aa8d8" };
const SPR_GEM = [
  "................",
  ".....oooooo.....",
  "....oCCCCCo.....",
  "...oCLLCCCDo....",
  "...oCLCCCCDo....",
  "....oCCCCDo.....",
  "..oCCCCCCDo.....",
  "...oCCCCCo......",
  "....oCCCo.......",
  ".....oCCo.......",
  "......oo........",
  "................",
  "................",
  "................",
  "................",
  "................",
];

const PAL_BRICK = { o: "#5e2a20", R: "#a04a3a", r: "#7a352a", H: "#c06a55" };
const SPR_BRICK = [
  "oooooooooooooooo",
  "oHHooooooHHooooo",
  "oRRRooooRRRroooo",
  "oRRRooooRRRroooo",
  "oooooooooooooooo",
  "oooHHoooooooHHoo",
  "oRRRrooooRRRrooo",
  "oRRRrooooRRRrooo",
  "oooooooooooooooo",
  "ooHHooooooooHHoo",
  "oRRRoooooRRRrooo",
  "oRRRoooooRRRrooo",
  "oooooooooooooooo",
  "................",
  "................",
  "................",
];

const PAL_STEEL = { o: "#232f4a", M: "#46587a", H: "#7e93bd", d: "#33405e", R: "#a8bce0" };
const SPR_STEEL = [
  "oooooooooooooooo",
  "oHHHHHHHHHHHHHHo",
  "oHMMMMMMMMMMMMHo",
  "oHMdMMMMMMMMdMHo",
  "oHMRMMMMMMMMRMHo",
  "oHMdMMMMMMMMdMHo",
  "oHMMMMMMMMMMMMHo",
  "oHMMMMMMMMMMMMHo",
  "oHMdMMMMMMMMdMHo",
  "oHMRMMMMMMMMRMHo",
  "oHMdMMMMMMMMdMHo",
  "oHMMMMMMMMMMMMHo",
  "oHMMMMMMMMMMMMHo",
  "oHddddddddddddHo",
  "oooooooooooooooo",
  "................",
];

const PAL_EXIT = { o: "#12122e", K: "#3a2a1a", G: "#2fbf62", g: "#1f7a3a", L: "#baffd0" };
const SPR_EXIT = [
  "oooooooooooooooo",
  "oKKKKKKKKKKKKKKo",
  "oKggggggggggggKo",
  "oKgLLLgggggLLgKo",
  "oKgLLLgggggLLgKo",
  "oKggggggggggggKo",
  "oKgLLggggggLLgKo",
  "oKgLLggggggLLgKo",
  "oKggggggggggggKo",
  "oKgLLLgggggLLgKo",
  "oKggggggggggggKo",
  "oKgLLggggggLLgKo",
  "oKggggggggggggKo",
  "oKKKKKKKKKKKKKKo",
  "oooooooooooooooo",
  "................",
];

// ---------- Hilfsfunktionen ----------

function drawSprite(ctx, rows, pal, px, py, flip = false) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = flip ? row[row.length - 1 - x] : row[x];
      if (ch === "." ) continue;
      const col = pal[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(px + x, py + y, 1, 1);
    }
  }
}

// Deterministischer Hash für stabile Texturen/Parallax-Positionen
function hash(n) {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 13; h = (h * 2246822519) >>> 0; h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---------- Hauptzeichnung ----------

/** Zeichnet den State. cam = Kameraposition in Zell-Koordinaten (float), now = ms-Timestamp. */
export function drawState(ctx, state, cam, now) {
  const viewPxW = VIEW_W * CELL, viewPxH = VIEW_H * CELL;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0b0b22";
  ctx.fillRect(0, 0, viewPxW * SCALE, viewPxH * SCALE);

  drawParallax(ctx, cam, now, viewPxW * SCALE, viewPxH * SCALE);

  ctx.setTransform(SCALE, 0, 0, SCALE, -cam.x * CELL * SCALE, -cam.y * CELL * SCALE);

  const x0 = Math.max(0, Math.floor(cam.x)), x1 = Math.min(state.cols - 1, Math.ceil(cam.x + VIEW_W));
  const y0 = Math.max(0, Math.floor(cam.y)), y1 = Math.min(state.rows - 1, Math.ceil(cam.y + VIEW_H));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      drawCell(ctx, state, x, y, state.grid[y][x], now);
    }
  }

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${state.flash / 12})`;
    ctx.fillRect(cam.x * CELL, cam.y * CELL, VIEW_W * CELL, VIEW_H * CELL);
  }

  // Vignette im Screen-Space
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createRadialGradient(
    viewPxW * SCALE / 2, viewPxH * SCALE / 2, viewPxH * SCALE * 0.42,
    viewPxW * SCALE / 2, viewPxH * SCALE / 2, viewPxW * SCALE * 0.78
  );
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, viewPxW * SCALE, viewPxH * SCALE);
}

// Zwei dezente Parallax-Ebenen (dunkle Fels-Silhouetten), bewegen sich langsamer als die Kamera
function drawParallax(ctx, cam, now, w, h) {
  for (let layer = 0; layer < 2; layer++) {
    const f = layer === 0 ? 0.25 : 0.5;
    const size = layer === 0 ? 90 : 50;
    ctx.fillStyle = layer === 0 ? "rgba(29,29,78,0.55)" : "rgba(35,35,92,0.45)";
    for (let i = 0; i < 14; i++) {
      const bx = hash(i * 7 + layer * 131) * (w + 400) - 200 - cam.x * CELL * SCALE * f;
      const by = hash(i * 13 + layer * 57) * (h + 200) - 100 - cam.y * CELL * SCALE * f;
      const wob = Math.sin(now / 2400 + i) * 4;
      ctx.beginPath();
      ctx.ellipse(((bx % (w + 400)) + (w + 400)) % (w + 400) - 200, by + wob, size * (0.6 + hash(i) * 0.7), size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCell(ctx, state, x, y, c, now) {
  const px = x * CELL, py = y * CELL;
  if (c.t === T.LEER) {
    if ((x + y) % 2 === 0) { ctx.fillStyle = "#101030"; ctx.fillRect(px, py, CELL, CELL); }
    return;
  }
  switch (c.t) {
    case T.ERDE: drawDirt(ctx, state, x, y); break;
    case T.FELSEN: {
      drawSprite(ctx, SPR_ROCK, PAL_ROCK, px, py);
      if (c.rock === ROCK_FALLEND) {
        ctx.fillStyle = "rgba(200,200,230,0.30)";
        ctx.fillRect(px + 4, py - 3, CELL - 8, 3);
        ctx.fillRect(px + 6, py - 6, CELL - 12, 2);
      }
      break;
    }
    case T.DIAMANT: {
      drawSprite(ctx, SPR_GEM, PAL_GEM, px, py);
      // animierter Lichtreflex, der über die Facette läuft
      const sweep = (now / 900 + x * 0.35 + y * 0.5) % 1;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(px + 3 + Math.floor(sweep * 9), py + 2 + Math.floor(sweep * 3), 2, 2);
      if (Math.sin(now / 400 + x + y) > 0.86) { // Sparkle
        ctx.fillRect(px + 7, py + 0, 2, 2); ctx.fillRect(px + 13, py + 6, 2, 2);
      }
      break;
    }
    case T.ZIEGEL: drawSprite(ctx, SPR_BRICK, PAL_BRICK, px, py); break;
    case T.STAHL: drawSprite(ctx, SPR_STEEL, PAL_STEEL, px, py); break;
    case T.AUSGANG: {
      if (!state.exitOpen) { drawSprite(ctx, SPR_BRICK, PAL_BRICK, px, py); break; }
      drawSprite(ctx, SPR_EXIT, PAL_EXIT, px, py);
      // pulsierender Glow + Lichtstrahlen
      const pulse = 0.5 + 0.5 * Math.sin(now / 300);
      ctx.fillStyle = `rgba(107,255,158,${0.10 + 0.12 * pulse})`;
      ctx.fillRect(px - 3, py - 3, CELL + 6, CELL + 6);
      ctx.fillStyle = `rgba(186,255,208,${0.25 + 0.35 * pulse})`;
      const ray = Math.floor(now / 160) % 3;
      ctx.fillRect(px + 3 + ray * 4, py + 2, 2, CELL - 4);
      break;
    }
    case T.SPIELER: drawPlayer(ctx, state, px, py, now); break;
    case T.FIREFLY: drawShadow(ctx, px, py); drawSprite(ctx, Math.sin(now / 90) > 0 ? SPR_FIREFLY_A : SPR_FIREFLY_B, PAL_FIREFLY, px, py); break;
    case T.BUTTERFLY: drawShadow(ctx, px, py); drawSprite(ctx, Math.sin(now / 130) > 0 ? SPR_BUTTERFLY_A : SPR_BUTTERFLY_B, PAL_BUTTERFLY, px, py); break;
    case T.EXPLOSION: drawExplosion(ctx, px, py, c.stage, now); break;
  }
}

function drawDirt(ctx, state, x, y) {
  const px = x * CELL, py = y * CELL;
  ctx.fillStyle = "#6e4c30";
  ctx.fillRect(px, py, CELL, CELL);
  ctx.fillStyle = "#54371f";
  const h = (x * 73856093 ^ y * 19349663) >>> 0;
  ctx.fillRect(px + 2 + (h % 10), py + 3 + ((h >> 4) % 9), 3, 2);
  ctx.fillRect(px + 3 + ((h >> 8) % 9), py + 9 + ((h >> 12) % 5), 2, 3);
  ctx.fillRect(px + 9 + ((h >> 16) % 5), py + 2 + ((h >> 20) % 8), 2, 2);
  // heller Rand, wenn oben frei ist (Kante zur Höhle)
  const above = y > 0 ? state.grid[y - 1][x].t : T.STAHL;
  if (above === T.LEER) {
    ctx.fillStyle = "#8a6242";
    ctx.fillRect(px, py, CELL, 2);
  }
}

function drawShadow(ctx, px, py) {
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(px + 3, py + 14, CELL - 6, 2);
}

function drawPlayer(ctx, state, px, py, now) {
  drawShadow(ctx, px, py);
  const moving = state.lastMoveRound !== undefined && state.round - state.lastMoveRound <= 2;
  const digging = state.lastDigRound !== undefined && state.round - state.lastDigRound <= 2;
  const dir = state.animDir ?? 1;
  let rows;
  if (digging) rows = SPR_PLAYER_DIG;
  else if (!moving) rows = SPR_PLAYER_IDLE;
  else rows = Math.sin(now / 110) > 0 ? SPR_PLAYER_WALK1 : SPR_PLAYER_WALK2;
  const bob = moving ? Math.round(Math.sin(now / 110) * 1) : 0;
  drawSprite(ctx, rows, PAL_PLAYER, px, py + bob, dir === 3);
  // occasional blink handled by sprite; lamp glow
  ctx.fillStyle = "rgba(255,248,208,0.25)";
  ctx.fillRect(px + (dir === 1 ? 12 : dir === 3 ? 2 : 6), py + 1, 3, 3);
}

function drawExplosion(ctx, px, py, stage, now) {
  const cols = ["#ffd75a", "#ff9a3d", "#ff6b81", "#ff3d5a", "#ffffff"];
  const col = cols[Math.min(stage, 4)];
  const grow = 4 + stage * 2 + Math.sin(now / 55) * 1.5;
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.92;
  ctx.beginPath(); ctx.arc(px + 8, py + 8, grow, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.beginPath(); ctx.arc(px + 8, py + 8, grow + 3, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(px + 6, py + 6, 4, 4);
  if (stage >= 1) { // Funkenflug
    const f = Math.floor(now / 80) % 4;
    ctx.fillStyle = cols[Math.max(0, stage - 1)];
    ctx.fillRect(px + [1, 13, 3, 11][f], py + [3, 4, 12, 12][f], 2, 2);
    ctx.fillRect(px + [12, 2, 13, 4][f], py + [12, 13, 2, 3][f], 2, 2);
  }
}

// ---------- Miniaturvorschau für die Menü-Karte ----------

export function drawPreview(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0b0b22";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const map = [
    "SSSSSSSSSSSSSSSSSSSS",
    "S..................S",
    "S..P....OO......*..S",
    "S..................S",
    "S....*......OO.....S",
    "S..........OO...F..S",
    "S......*...........S",
    "S..................S",
    "S..O.........O....X.S",
    "S..................S",
    "SSSSSSSSSSSSSSSSSSSS",
  ];
  const s = 2; // 2 px pro logischem Pixel in der Vorschau
  const ox = 30, oy = 14;
  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y].length; x++) {
      const ch = map[y][x];
      const px = ox + x * CELL * s / 2, py = oy + y * CELL * s / 2;
      const k = s / 2;
      if (ch === "S") { ctx.fillStyle = PAL_STEEL.M; ctx.fillRect(px, py, CELL * k, CELL * k); ctx.fillStyle = PAL_STEEL.H; ctx.fillRect(px, py, CELL * k, 2); }
      else if (ch === ".") { ctx.fillStyle = "#6e4c30"; ctx.fillRect(px, py, CELL * k, CELL * k); }
      else if (ch === "O") { ctx.fillStyle = PAL_ROCK.G; ctx.fillRect(px + 2, py + 2, CELL * k - 4, CELL * k - 4); ctx.fillStyle = PAL_ROCK.H; ctx.fillRect(px + 4, py + 4, 5, 4); }
      else if (ch === "*") { ctx.fillStyle = PAL_GEM.C; ctx.fillRect(px + 5, py + 3, CELL * k - 10, CELL * k - 6); }
      else if (ch === "P") { ctx.fillStyle = PAL_PLAYER.B; ctx.fillRect(px + 3, py + 5, CELL * k - 6, CELL * k - 8); ctx.fillStyle = PAL_PLAYER.H; ctx.fillRect(px + 3, py + 2, CELL * k - 6, 4); }
      else if (ch === "X") { ctx.fillStyle = PAL_EXIT.G; ctx.fillRect(px + 2, py + 2, CELL * k - 4, CELL * k - 4); }
      else if (ch === "F") { ctx.fillStyle = PAL_FIREFLY.B; ctx.fillRect(px + 4, py + 5, CELL * k - 8, CELL * k - 10); ctx.fillStyle = PAL_FIREFLY.W; ctx.fillRect(px + 2, py + 3, 4, 3); ctx.fillRect(px + CELL * k - 6, py + 3, 4, 3); }
    }
  }
}
