// Gemfall – Rendering 2026: Kamera-Sichtfenster (20x12 Zellen) mit weichem Scrolling,
// größere Zellen (16px × 3) und animierte Charaktere. Reine Zeichenlogik, kein DOM-State.
import { T, ROCK_FALLEND } from "./engine.js";

export const CELL = 16;        // logische Zellgröße
export const SCALE = 3;        // Zoomfaktor auf dem Canvas
export const VIEW_W = 20;      // sichtbare Zellen horizontal
export const VIEW_H = 12;      // sichtbare Zellen vertikal

const C = {
  bg: "#0d0d26",
  bgAlt: "#12122e",
  erde: "#6e4c30", erdeDark: "#54371f",
  fels: "#6a6a85", felsDark: "#4a4a63", felsHi: "#a8a8c8",
  diamant: "#4fd8ff", diamantHi: "#d8f7ff",
  ziegel: "#a04a3a", ziegelDark: "#6e2f24",
  stahl: "#46587a", stahlHi: "#7e93bd",
  fireflyBody: "#ff6b81", fireflyWing: "#ffd75a",
  butterflyWing: "#9d7bff", butterflyWing2: "#e8e8ff", butterflyBody: "#5a3da8",
  spielerHelm: "#ffd75a", spielerBody: "#5a8fec", spielerSkin: "#ffcf9e",
  ausgangA: "#6bff9e", ausgangB: "#ffffff",
  explosion: ["#ffd75a", "#ff9a3d", "#ff6b81", "#ff3d5a", "#ffffff"],
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Zeichnet den State. cam = Kameraposition in Zell-Koordinaten (float), now = ms-Timestamp. */
export function drawState(ctx, state, cam, now) {
  const viewPxW = VIEW_W * CELL, viewPxH = VIEW_H * CELL;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, viewPxW * SCALE, viewPxH * SCALE);

  ctx.setTransform(SCALE, 0, 0, SCALE, -cam.x * CELL * SCALE, -cam.y * CELL * SCALE);

  // Culling: nur sichtbare Zellen zeichnen
  const x0 = Math.max(0, Math.floor(cam.x)), x1 = Math.min(state.cols - 1, Math.ceil(cam.x + VIEW_W));
  const y0 = Math.max(0, Math.floor(cam.y)), y1 = Math.min(state.rows - 1, Math.ceil(cam.y + VIEW_H));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      drawCell(ctx, state, x, y, state.grid[y][x], now);
    }
  }

  // Weißer Blitz beim Öffnen des Ausgangs
  if (state.flash > 0) {
    ctx.setTransform(SCALE, 0, 0, SCALE, -cam.x * CELL * SCALE, -cam.y * CELL * SCALE);
    ctx.fillStyle = `rgba(255,255,255,${state.flash / 12})`;
    ctx.fillRect(cam.x * CELL, cam.y * CELL, VIEW_W * CELL, VIEW_H * CELL);
  }

  // Vignette im Screen-Space
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createRadialGradient(
    viewPxW * SCALE / 2, viewPxH * SCALE / 2, viewPxH * SCALE * 0.45,
    viewPxW * SCALE / 2, viewPxH * SCALE / 2, viewPxW * SCALE * 0.75
  );
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, viewPxW * SCALE, viewPxH * SCALE);
}

// Dezentes Schachbrettmuster für LEER, damit Bewegung lesbar bleibt
function drawCell(ctx, state, x, y, c, now) {
  const px = x * CELL, py = y * CELL;
  if (c.t === T.LEER) {
    if ((x + y) % 2 === 0) { ctx.fillStyle = C.bgAlt; ctx.fillRect(px, py, CELL, CELL); }
    return;
  }
  switch (c.t) {
    case T.ERDE: {
      ctx.fillStyle = C.erde; ctx.fillRect(px, py, CELL, CELL);
      ctx.fillStyle = C.erdeDark;
      // stabiles Speckelmuster pro Zelle
      const h = (x * 73856093 ^ y * 19349663) >>> 0;
      ctx.fillRect(px + (h % 9) + 2, py + ((h >> 4) % 9) + 2, 3, 3);
      ctx.fillRect(px + ((h >> 8) % 10) + 2, py + ((h >> 12) % 10) + 2, 2, 2);
      break;
    }
    case T.FELSEN: {
      ctx.fillStyle = C.felsDark; ctx.fillRect(px + 1, py + 2, CELL - 2, CELL - 3);
      ctx.fillStyle = C.fels; ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 4);
      ctx.fillStyle = C.felsHi; ctx.fillRect(px + 3, py + 3, 5, 4);
      if (c.rock === ROCK_FALLEND) { // leichte Bewegungsunschärfe nach oben
        ctx.fillStyle = "rgba(168,168,200,0.35)";
        ctx.fillRect(px + 3, py - 3, CELL - 6, 3);
      }
      break;
    }
    case T.DIAMANT: {
      const pulse = 0.5 + 0.5 * Math.sin(now / 280 + x * 0.7 + y * 0.9);
      ctx.fillStyle = C.diamant;
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 2); ctx.lineTo(px + 13, py + 8);
      ctx.lineTo(px + 8, py + 14); ctx.lineTo(px + 3, py + 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = C.diamantHi;
      ctx.globalAlpha = 0.4 + 0.6 * pulse;
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 4); ctx.lineTo(px + 10, py + 8);
      ctx.lineTo(px + 8, py + 12); ctx.lineTo(px + 6, py + 8);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      // Sparkle
      if (pulse > 0.92) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(px + 7, py + 1, 2, 2); ctx.fillRect(px + 13, py + 7, 2, 2);
      }
      break;
    }
    case T.ZIEGEL: {
      ctx.fillStyle = C.ziegel; ctx.fillRect(px, py, CELL, CELL);
      ctx.fillStyle = C.ziegelDark;
      ctx.fillRect(px, py + 7, CELL, 1);
      ctx.fillRect(px + 7, py, 1, 7);
      ctx.fillRect(px + 3, py + 8, 1, 8);
      ctx.fillRect(px + 11, py + 8, 1, 8);
      break;
    }
    case T.STAHL: {
      ctx.fillStyle = C.stahl; ctx.fillRect(px, py, CELL, CELL);
      ctx.fillStyle = C.stahlHi;
      ctx.fillRect(px, py, CELL, 2);
      ctx.fillStyle = C.stahlDark ?? "#2e3a55";
      ctx.fillRect(px + 2, py + 3, 2, 2); ctx.fillRect(px + 12, py + 3, 2, 2);
      ctx.fillRect(px + 2, py + 11, 2, 2); ctx.fillRect(px + 12, py + 11, 2, 2);
      break;
    }
    case T.AUSGANG: {
      if (!state.exitOpen) { drawCell(ctx, state, x, y, { t: T.ZIEGEL }, now); break; }
      const blink = Math.sin(now / 250) > 0;
      // Glow
      ctx.fillStyle = "rgba(107,255,158,0.18)";
      ctx.fillRect(px - 3, py - 3, CELL + 6, CELL + 6);
      ctx.fillStyle = blink ? C.ausgangA : C.ausgangB;
      ctx.fillRect(px + 2, py + 1, CELL - 4, CELL - 2);
      ctx.fillStyle = "#0d0d26";
      ctx.font = "bold 10px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("X", px + 8, py + 9);
      break;
    }
    case T.SPIELER: drawPlayer(ctx, state, px, py, now); break;
    case T.FIREFLY: drawFirefly(ctx, px, py, now); break;
    case T.BUTTERFLY: drawButterfly(ctx, px, py, now); break;
    case T.EXPLOSION: drawExplosion(ctx, px, py, c.stage, now); break;
  }
}

function drawPlayer(ctx, state, px, py, now) {
  const moving = state.lastMoveRound !== undefined && state.round - state.lastMoveRound <= 2;
  const bob = moving ? Math.round(Math.sin(now / 90) * 1.5) : 0;
  const dir = state.animDir ?? 1;
  const y = py + bob;
  // Beine (Laufanimation)
  ctx.fillStyle = "#2e4a8a";
  if (moving) {
    const step = Math.sin(now / 90) > 0 ? 2 : 0;
    ctx.fillRect(px + 4, y + 13, 3, 3 - step * 0); ctx.fillRect(px + 9, y + 13, 3, 3);
    ctx.fillRect(px + 4 + (step ? 1 : -1), y + 14, 3, 2); ctx.fillRect(px + 9 - (step ? 1 : -1), y + 14, 3, 2);
  } else {
    ctx.fillRect(px + 4, y + 13, 3, 3); ctx.fillRect(px + 9, y + 13, 3, 3);
  }
  // Körper
  ctx.fillStyle = C.spielerBody; ctx.fillRect(px + 3, y + 7, 10, 7);
  // Kopf + Helm
  ctx.fillStyle = C.spielerSkin; ctx.fillRect(px + 4, y + 3, 8, 5);
  ctx.fillStyle = C.spielerHelm; ctx.fillRect(px + 3, y + 1, 10, 4);
  ctx.fillRect(px + (dir === 1 ? 11 : dir === 3 ? 1 : 3), y, 4, 2); // Helmlampe
  ctx.fillStyle = "#fff8d0"; ctx.fillRect(px + (dir === 1 ? 12 : dir === 3 ? 1 : 4), y, 2, 2);
  // Augen je nach Blickrichtung
  ctx.fillStyle = "#0d0d26";
  if (dir === 1) { ctx.fillRect(px + 9, y + 5, 2, 2); ctx.fillRect(px + 6, y + 5, 1, 2); }
  else if (dir === 3) { ctx.fillRect(px + 5, y + 5, 2, 2); ctx.fillRect(px + 9, y + 5, 1, 2); }
  else if (dir === 0) { ctx.fillRect(px + 5, y + 4, 2, 2); ctx.fillRect(px + 9, y + 4, 2, 2); }
  else { ctx.fillRect(px + 5, y + 6, 2, 2); ctx.fillRect(px + 9, y + 6, 2, 2); }
}

function drawFirefly(ctx, px, py, now) {
  const flap = Math.sin(now / 70);
  // Flügel
  ctx.fillStyle = C.fireflyWing;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(px + 1, py + 3 + (flap > 0 ? -2 : 0), 5, 3);
  ctx.fillRect(px + 10, py + 3 + (flap > 0 ? -2 : 0), 5, 3);
  ctx.globalAlpha = 1;
  // Körper
  ctx.fillStyle = C.fireflyBody;
  ctx.beginPath(); ctx.arc(px + 8, py + 9, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0d0d26";
  ctx.fillRect(px + 6, py + 7, 2, 2); ctx.fillRect(px + 9, py + 7, 2, 2);
  // Glühen
  ctx.fillStyle = `rgba(255,215,90,${0.4 + 0.3 * Math.sin(now / 120)})`;
  ctx.beginPath(); ctx.arc(px + 8, py + 12, 2.5, 0, Math.PI * 2); ctx.fill();
}

function drawButterfly(ctx, px, py, now) {
  const flap = Math.sin(now / 110);
  const wingH = 5 + Math.round(Math.abs(flap) * 3);
  ctx.fillStyle = C.butterflyWing;
  ctx.fillRect(px + 1, py + 6 - wingH / 2, 5, wingH);
  ctx.fillRect(px + 10, py + 6 - wingH / 2, 5, wingH);
  ctx.fillStyle = C.butterflyWing2;
  ctx.fillRect(px + 2, py + 7 - wingH / 2, 2, Math.max(2, wingH - 2));
  ctx.fillRect(px + 12, py + 7 - wingH / 2, 2, Math.max(2, wingH - 2));
  ctx.fillStyle = C.butterflyBody;
  ctx.fillRect(px + 7, py + 4, 3, 9);
}

function drawExplosion(ctx, px, py, stage, now) {
  const col = C.explosion[Math.min(stage, 4)];
  const grow = 4 + stage * 2 + (Math.sin(now / 60) * 1.5);
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.9;
  ctx.beginPath(); ctx.arc(px + 8, py + 8, grow, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(px + 6, py + 6, 4, 4);
  // Funken
  if (stage >= 2) {
    ctx.fillStyle = C.explosion[Math.max(0, stage - 1)];
    const f = Math.floor(now / 90) % 4;
    ctx.fillRect(px + [2, 12, 3, 11][f], py + [3, 4, 12, 12][f], 2, 2);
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
      else if (c === "P") { ctx.fillStyle = C.spielerBody; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
      else if (c === "X") { ctx.fillStyle = C.ausgangA; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
      else if (c === "F") { ctx.fillStyle = C.fireflyBody; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
    }
  }
}
