// Gemfall – Rendering (separat vom Simulationskern). Zellgröße 16x16, auf 2x skaliert.
import { T, ROCK_FALLEND } from "./engine.js";

export const CELL = 16;
export const SCALE = 2;

const C = {
  bg: "#0d0d26",
  erde: "#6e4c30", erdeDark: "#5a3d26",
  fels: "#6a6a85", felsHi: "#9a9ab5",
  diamant: "#4fd8ff", diamantHi: "#bff3ff",
  ziegel: "#a04a3a", ziegelDark: "#7a352a",
  stahl: "#5a6a8a", stahlHi: "#8fa3c8",
  fireflyA: "#ffd75a", fireflyB: "#ff6b81",
  butterflyA: "#9d7bff", butterflyB: "#e8e8ff",
  spieler: "#e8e8ff", spielerAcc: "#5a8fec",
  ausgangOffenA: "#6bff9e", ausgangOffenB: "#ffffff",
  explosion: ["#ffd75a", "#ff9a3d", "#ff6b81", "#ff3d5a", "#ffffff"],
};

/** Zeichnet einen State. Erwartet ctx mit imageSmoothingEnabled=false. */
export function drawState(ctx, state, canvas) {
  const w = state.cols * CELL, h = state.rows * CELL;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      drawCell(ctx, state, x, y, state.grid[y][x]);
    }
  }

  // Weißer Blitz beim Öffnen des Ausgangs
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${state.flash / 10})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function drawCell(ctx, state, x, y, c) {
  const px = x * CELL, py = y * CELL;
  const blink = (state.round >> 1) % 2 === 0; // 2-Runden-Takt
  switch (c.t) {
    case T.ERDE:
      ctx.fillStyle = C.erde; ctx.fillRect(px, py, CELL, CELL);
      ctx.fillStyle = C.erdeDark;
      ctx.fillRect(px + 3, py + 4, 3, 3); ctx.fillRect(px + 10, py + 9, 3, 3); ctx.fillRect(px + 6, py + 12, 3, 3);
      break;
    case T.FELSEN:
      ctx.fillStyle = C.fels; ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = C.felsHi; ctx.fillRect(px + 3, py + 3, 5, 5);
      if (c.rock === ROCK_FALLEND) { ctx.fillStyle = "#ffffff"; ctx.fillRect(px + 10, py + 9, 3, 3); }
      break;
    case T.DIAMANT:
      ctx.fillStyle = blink ? C.diamant : C.diamantHi;
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 2); ctx.lineTo(px + 14, py + 8);
      ctx.lineTo(px + 8, py + 14); ctx.lineTo(px + 2, py + 8);
      ctx.closePath(); ctx.fill();
      break;
    case T.ZIEGEL:
      ctx.fillStyle = C.ziegel; ctx.fillRect(px, py, CELL, CELL);
      ctx.fillStyle = C.ziegelDark;
      ctx.fillRect(px, py + 7, CELL, 1); ctx.fillRect(px + 7, py, 1, 7); ctx.fillRect(px + 3, py + 8, 1, 8);
      break;
    case T.STAHL:
      ctx.fillStyle = C.stahl; ctx.fillRect(px, py, CELL, CELL);
      ctx.fillStyle = C.stahlHi;
      ctx.fillRect(px + 2, py + 2, 2, 2); ctx.fillRect(px + 12, py + 2, 2, 2);
      ctx.fillRect(px + 2, py + 12, 2, 2); ctx.fillRect(px + 12, py + 12, 2, 2);
      break;
    case T.AUSGANG:
      if (!state.exitOpen) { drawCell(ctx, state, x, y, { t: T.ZIEGEL }); break; } // geschlossen: sieht aus wie Ziegel
      ctx.fillStyle = blink ? C.ausgangOffenA : C.ausgangOffenB;
      ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = "#0d0d26";
      ctx.font = "10px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("X", px + 8, py + 9);
      break;
    case T.SPIELER: {
      ctx.fillStyle = C.spieler; ctx.fillRect(px + 2, py + 2, CELL - 4, CELL - 4);
      ctx.fillStyle = C.spielerAcc; ctx.fillRect(px + 2, py + 2, CELL - 4, 4);
      ctx.fillStyle = "#0d0d26";
      const d = state.inputDir;
      const ex = d === 1 ? 9 : d === 3 ? 4 : 6;
      ctx.fillRect(px + ex, py + 8, 2, 2); ctx.fillRect(px + (d === 1 ? 11 : d === 3 ? 6 : 8), py + 8, 2, 2);
      break;
    }
    case T.FIREFLY:
      ctx.fillStyle = blink ? C.fireflyA : C.fireflyB;
      ctx.beginPath(); ctx.arc(px + 8, py + 8, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0d0d26";
      ctx.fillRect(px + 5, py + 6, 2, 2); ctx.fillRect(px + 9, py + 6, 2, 2);
      break;
    case T.BUTTERFLY:
      ctx.fillStyle = blink ? C.butterflyA : C.butterflyB;
      ctx.fillRect(px + 2, py + 4, 5, 8); ctx.fillRect(px + 9, py + 4, 5, 8);
      ctx.fillStyle = C.butterflyA; ctx.fillRect(px + 6, py + 6, 4, 4);
      break;
    case T.EXPLOSION: {
      const col = C.explosion[Math.min(c.stage, 4)];
      ctx.fillStyle = col;
      ctx.fillRect(px, py, CELL, CELL);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(px + 5, py + 5, 6, 6);
      break;
    }
    default: break; // LEER
  }
}

// Statische Miniaturvorschau für die Menü-Karte
export function drawPreview(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const t = 10;
  const rows = [
    "SSSSSSSSSSSSSSSSSS",
    "S......O.........S",
    "S..P...OO......*.S",
    "S................S",
    "S....*......OO...S",
    "S..........OO....S",
    "S......*....F..*.S",
    "S................S",
    "S..O.........O...S",
    "S................S",
    "S..............X.S",
    "SSSSSSSSSSSSSSSSSS",
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const c = rows[y][x];
      const px = x * t + 20, py = 20 + y * t;
      if (c === "S") { ctx.fillStyle = C.stahl; ctx.fillRect(px, py, t, t); }
      else if (c === ".") { ctx.fillStyle = C.erde; ctx.fillRect(px, py, t, t); }
      else if (c === "O") { ctx.fillStyle = C.fels; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
      else if (c === "*") { ctx.fillStyle = C.diamant; ctx.fillRect(px + 2, py + 2, t - 4, t - 4); }
      else if (c === "P") { ctx.fillStyle = C.spieler; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
      else if (c === "X") { ctx.fillStyle = C.ausgangOffenA; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
      else if (c === "F") { ctx.fillStyle = C.fireflyB; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
    }
  }
}
