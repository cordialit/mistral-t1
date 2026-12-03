// Pixel Runner – kompakter Sidescroller/Jump'n'Run mit scrollender Kamera.
// Physik: Gravitation, Laufbeschleunigung, festes Sprungprofil. Kollision per AABB gegen Tile-Grid.

import { LEVELS } from "./levels.js";

const W = 960;
const H = 540;
const TILE = 36;
const ROWS = 15;

const GRAVITY = 2000;
const RUN_ACCEL = 2600;
const RUN_MAX = 280;
const FRICTION = 2200;
const JUMP_VY = -680;
const STOMP_BOUNCE = -420;
const COYOTE_MS = 90;
const JUMP_BUFFER_MS = 120;

const SCORE_COIN = 10;
const SCORE_STOMP = 50;
const SCORE_LEVEL = 200;

export const PIXELRUNNER_INFO = {
  title: "Pixel Runner",
  description: "Laufe, springe und stompe dich durch drei Level. Sammle Münzen, weiche Stacheln aus und erreiche die Zielflagge!",
  controls: ["←/→ oder A/D", "Leertaste = Springen", "Esc = Pause"],
  hint: "Gegner von oben stompen! Seitlicher Kontakt kostet ein Leben. D = Doppelsprung.",
  instructions: `
    <p><strong>Ziel:</strong> Erreiche die Zielflagge (<strong>F</strong>) am Levelende. 3 Level, 3 Leben.</p>
    <ul>
      <li><kbd>←</kbd>/<kbd>→</kbd> oder <kbd>A</kbd>/<kbd>D</kbd> – laufen</li>
      <li><kbd>Leertaste</kbd> (oder <kbd>↑</kbd>/<kbd>W</kbd>) – springen</li>
      <li><kbd>Esc</kbd> / <kbd>P</kbd> – Pause</li>
      <li>Gegner (<strong>G</strong>) besiegst du per Stomp (draufspringen), seitlicher Kontakt kostet ein Leben</li>
      <li><strong>C</strong> = Münze, <strong>S</strong> = Stacheln (tödlich), <strong>M</strong> = bewegliche Plattform, <strong>D</strong> = Doppelsprung</li>
    </ul>`,
  canvasWidth: W,
  canvasHeight: H,
  hudExtraLabel: "Münzen",
  drawPreview,
};

export function createPixelRunner(canvas, ctx, services) {
  return new PixelRunnerGame(canvas, ctx, services);
}

class PixelRunnerGame {
  constructor(canvas, ctx, services) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.services = services;
    this.score = 0;
    this.lives = 3;
    this.coins = 0;
    this.running = false;
    this._loadLevel(0);
  }

  start() { this.running = true; this._pushHud(); }
  stop() { this.running = false; }

  _loadLevel(index) {
    this.levelIndex = index;
    const def = LEVELS[index];
    this.cols = def.map[0].length;
    this.solid = [];
    this.coinsArr = [];
    this.spikes = [];
    this.enemies = [];
    this.platforms = [];
    this.pickups = [];
    this.flag = null;
    for (let y = 0; y < ROWS; y++) {
      this.solid.push(new Array(this.cols).fill(false));
      const row = def.map[y];
      for (let x = 0; x < this.cols; x++) {
        const c = row[x];
        if (c === "#") this.solid[y][x] = true;
        else if (c === "C") this.coinsArr.push({ x, y, taken: false });
        else if (c === "S") this.spikes.push({ x, y });
        else if (c === "G") this.enemies.push({ x: x * TILE + 4, y: y * TILE + 4, w: TILE - 8, h: TILE - 8, vx: -60, alive: true });
        else if (c === "M") this.platforms.push({ x, y, baseX: x, t: Math.random() * Math.PI * 2 });
        else if (c === "D") this.pickups.push({ x, y, kind: "D" });
        else if (c === "F") this.flag = { x, y };
        else if (c === "P") this.playerStart = { x, y };
      }
    }
    this._resetPlayer();
    this.camX = 0;
  }

  _resetPlayer() {
    this.player = {
      x: this.playerStart.x * TILE + 4,
      y: this.playerStart.y * TILE + 2,
      w: 26, h: 32,
      vx: 0, vy: 0,
      onGround: false,
      jumpsLeft: 1,
      hasDoubleJump: false,
      coyote: 0,
      jumpBuffer: 0,
    };
  }

  _pushHud() {
    this.services.setHud({
      score: this.score,
      level: this.levelIndex + 1,
      lives: this.lives,
      extra: this.coins,
    });
  }

  _tileSolid(tx, ty) {
    if (tx < 0 || tx >= this.cols) return true; // seitlich offen = Wand (Levelrand)
    if (ty < 0 || ty >= ROWS) return false;
    return this.solid[ty][tx];
  }

  _rectHitsSolid(x, y, w, h) {
    const x0 = Math.floor(x / TILE), x1 = Math.floor((x + w - 0.01) / TILE);
    const y0 = Math.floor(y / TILE), y1 = Math.floor((y + h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++)
        if (this._tileSolid(tx, ty)) return true;
    return false;
  }

  update(dt) {
    if (!this.running) return;
    const dtMs = dt * 1000;
    const inp = this.services.input;
    const p = this.player;

    // Plattformen bewegen (horizontal, sinusförmig ±2.5 Tiles) und Spieler mitnehmen
    for (const pl of this.platforms) {
      const oldPx = pl.baseX + Math.sin(pl.t) * 2.5;
      pl.t += dt * 1.4;
      pl.px = pl.baseX + Math.sin(pl.t) * 2.5;
      pl.dx = (pl.px - oldPx) * TILE;
      pl.x = Math.round(pl.px);
      // Spieler steht auf der Plattform?
      const feetY = p.y + p.h;
      const onTop = Math.abs(feetY - pl.y * TILE) < 6 &&
        p.x + p.w > pl.px * TILE && p.x < (pl.px + 1) * TILE && p.vy >= 0;
      if (onTop) { p.x += pl.dx; p.y = pl.y * TILE - p.h; p.vy = 0; p.onGround = true; }
    }

    // Laufen
    if (inp.isDown("left")) { p.vx = Math.max(p.vx - RUN_ACCEL * dt, -RUN_MAX); }
    else if (inp.isDown("right")) { p.vx = Math.min(p.vx + RUN_ACCEL * dt, RUN_MAX); }
    else {
      const f = FRICTION * dt;
      p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f;
    }

    // Springen (Leertaste/↑/W) mit Buffer & Coyote-Time
    if (inp.wasPressed("action") || inp.wasPressed("up")) p.jumpBuffer = JUMP_BUFFER_MS;
    p.jumpBuffer -= dtMs;
    p.coyote -= dtMs;
    if (p.jumpBuffer > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = JUMP_VY;
        p.onGround = false; p.coyote = 0; p.jumpBuffer = 0;
        this.services.sound.play("jump");
      } else if (p.hasDoubleJump && p.jumpsLeft > 0) {
        p.vy = JUMP_VY * 0.9;
        p.jumpsLeft--;
        p.jumpBuffer = 0;
        this.services.sound.play("jump");
      }
    }

    // Gravitation
    p.vy = Math.min(p.vy + GRAVITY * dt, 900);

    // X-Kollision
    p.x += p.vx * dt;
    if (this._rectHitsSolid(p.x, p.y, p.w, p.h)) {
      if (p.vx > 0) p.x = Math.floor((p.x + p.w) / TILE) * TILE - p.w - 0.01;
      else if (p.vx < 0) p.x = Math.floor(p.x / TILE + 1) * TILE + 0.01;
      p.vx = 0;
    }
    // Y-Kollision
    const wasFalling = p.vy > 0;
    p.y += p.vy * dt;
    p.onGround = false;
    if (this._rectHitsSolid(p.x, p.y, p.w, p.h)) {
      if (p.vy > 0) {
        p.y = Math.floor((p.y + p.h) / TILE) * TILE - p.h - 0.01;
        p.onGround = true; p.coyote = COYOTE_MS; p.jumpsLeft = p.hasDoubleJump ? 2 : 1;
      } else if (p.vy < 0) {
        p.y = Math.floor(p.y / TILE + 1) * TILE + 0.01;
      }
      p.vy = 0;
    }
    if (p.onGround && wasFalling) { /* Landung – kein Sound nötig */ }

    // Kamera
    const levelW = this.cols * TILE;
    this.camX = Math.max(0, Math.min(p.x + p.w / 2 - W * 0.4, levelW - W));

    // Münzen
    for (const c of this.coinsArr) {
      if (c.taken) continue;
      if (this._overlap(p, { x: c.x * TILE + 6, y: c.y * TILE + 6, w: TILE - 12, h: TILE - 12 })) {
        c.taken = true;
        this.coins++;
        this.score += SCORE_COIN;
        this.services.sound.play("coin");
      }
    }

    // Power-up Doppelsprung
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      if (this._overlap(p, { x: pk.x * TILE + 4, y: pk.y * TILE + 4, w: TILE - 8, h: TILE - 8 })) {
        pk.taken = true;
        p.hasDoubleJump = true;
        p.jumpsLeft = 2;
        this.score += SCORE_COIN * 5;
        this.services.sound.play("powerup");
      }
    }

    // Stacheln
    for (const s of this.spikes) {
      if (this._overlap(p, { x: s.x * TILE + 4, y: s.y * TILE + TILE / 2, w: TILE - 8, h: TILE / 2 })) {
        return this._loseLife("Stacheln!");
      }
    }

    // Gegner
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.x += e.vx * dt;
      // Richtung wechseln an Wänden/Kanten
      const aheadX = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
      const midY = e.y + e.h / 2;
      const wallAhead = this._rectHitsSolid(aheadX, e.y + 2, 2, e.h - 4);
      const groundAhead = this._tileSolid(Math.floor(aheadX / TILE), Math.floor((e.y + e.h + 4) / TILE));
      if (wallAhead || !groundAhead) e.vx = -e.vx;
      if (this._overlap(p, e)) {
        const stomping = p.vy > 0 && (p.y + p.h) - e.y < 18;
        if (stomping) {
          e.alive = false;
          p.vy = STOMP_BOUNCE;
          this.score += SCORE_STOMP;
          this.services.sound.play("stomp");
        } else {
          return this._loseLife("Gegner berührt!");
        }
      }
    }

    // In die Tiefe gefallen
    if (p.y > ROWS * TILE + 40) return this._loseLife("In die Tiefe gefallen!");

    // Zielflagge
    if (this.flag && this._overlap(p, { x: this.flag.x * TILE, y: this.flag.y * TILE - TILE * 2, w: TILE, h: TILE * 3 })) {
      return this._levelComplete();
    }

    this._pushHud();
  }

  _overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  _loseLife(reason) {
    this.lives--;
    this.services.sound.play("die");
    if (this.lives <= 0) {
      this.services.onGameEnd({ win: false, score: this.score, reason });
      return;
    }
    // Level neu starten, Münzen bleiben eingesammelt? Nein: kompletter Neustart des Levels
    const coinsBefore = this.coins;
    this._loadLevel(this.levelIndex);
    this.coins = coinsBefore;
  }

  _levelComplete() {
    this.score += SCORE_LEVEL + this.lives * 50;
    this.services.sound.play("levelup");
    if (this.levelIndex + 1 >= LEVELS.length) {
      this.services.onGameEnd({ win: true, score: this.score, reason: "Alle 3 Level geschafft!" });
    } else {
      this._loadLevel(this.levelIndex + 1);
    }
  }

  // ---------- Rendering ----------

  render() {
    const { ctx } = this;
    // Himmel
    ctx.fillStyle = "#14143a";
    ctx.fillRect(0, 0, W, H);
    // dezente Parallax-Sterne
    ctx.fillStyle = "rgba(232,232,255,0.25)";
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 173 - this.camX * 0.3) % (W + 40)) - 20;
      const sy = (i * 97) % (H - 100);
      ctx.fillRect(((sx % W) + W) % W, sy, 3, 3);
    }

    ctx.save();
    ctx.translate(-Math.round(this.camX), 0);

    // Tiles
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (!this.solid[y][x]) continue;
        const px = x * TILE, py = y * TILE;
        ctx.fillStyle = "#3d3d8f";
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "#5a8fec";
        ctx.fillRect(px + 3, py + 3, TILE - 6, 8);
        if (y + 1 < ROWS && !this.solid[y + 1][x]) {
          ctx.fillStyle = "#6bff9e";
          ctx.fillRect(px + 3, py + 3, TILE - 6, 4);
        }
      }
    }

    // Münzen
    for (const c of this.coinsArr) {
      if (c.taken) continue;
      const px = c.x * TILE + TILE / 2, py = c.y * TILE + TILE / 2;
      ctx.fillStyle = "#ffd75a";
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#b8860b";
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    }

    // Power-ups
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      ctx.fillStyle = "#9d7bff";
      ctx.fillRect(pk.x * TILE + 6, pk.y * TILE + 6, TILE - 12, TILE - 12);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 16px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("D", pk.x * TILE + TILE / 2, pk.y * TILE + TILE / 2 + 1);
    }

    // Stacheln
    for (const s of this.spikes) {
      const px = s.x * TILE, py = s.y * TILE;
      ctx.fillStyle = "#ff6b81";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(px + i * 12, py + TILE);
        ctx.lineTo(px + i * 12 + 6, py + TILE / 2);
        ctx.lineTo(px + i * 12 + 12, py + TILE);
        ctx.closePath(); ctx.fill();
      }
    }

    // Bewegliche Plattformen
    for (const pl of this.platforms) {
      const px = pl.px * TILE, py = pl.y * TILE;
      ctx.fillStyle = "#9d7bff";
      ctx.fillRect(px, py + 6, TILE, TILE - 12);
      ctx.fillStyle = "#c9b8ff";
      ctx.fillRect(px + 3, py + 6, TILE - 6, 4);
    }

    // Gegner
    for (const e of this.enemies) {
      if (!e.alive) continue;
      ctx.fillStyle = "#ff6b81";
      ctx.fillRect(e.x, e.y, e.w, e.h);
      ctx.fillStyle = "#fff";
      ctx.fillRect(e.x + (e.vx > 0 ? 16 : 5), e.y + 8, 6, 6);
      ctx.fillStyle = "#14143a";
      ctx.fillRect(e.x + (e.vx > 0 ? 18 : 7), e.y + 10, 3, 3);
    }

    // Zielflagge
    if (this.flag) {
      const fx = this.flag.x * TILE, fy = this.flag.y * TILE;
      ctx.fillStyle = "#8d8da8";
      ctx.fillRect(fx + TILE / 2 - 2, fy - TILE * 2, 4, TILE * 3);
      ctx.fillStyle = "#6bff9e";
      ctx.beginPath();
      ctx.moveTo(fx + TILE / 2 + 2, fy - TILE * 2);
      ctx.lineTo(fx + TILE + 14, fy - TILE * 2 + 10);
      ctx.lineTo(fx + TILE / 2 + 2, fy - TILE * 2 + 20);
      ctx.closePath(); ctx.fill();
    }

    // Spieler
    const p = this.player;
    ctx.fillStyle = "#ffd75a";
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = "#14143a";
    const eyeX = p.vx >= 0 ? p.x + 15 : p.x + 6;
    ctx.fillRect(eyeX, p.y + 8, 5, 5);
    ctx.fillRect(p.x + 5, p.y + 22, p.w - 10, 3);
    if (p.hasDoubleJump) {
      ctx.fillStyle = "#9d7bff";
      ctx.fillRect(p.x + 4, p.y - 5, p.w - 8, 4);
    }

    ctx.restore();
  }
}

// Statische Miniaturvorschau für die Menü-Karte
function drawPreview(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#14143a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const t = 12;
  const groundY = canvas.height - 40;
  ctx.fillStyle = "#3d3d8f";
  ctx.fillRect(0, groundY, canvas.width, 40);
  ctx.fillStyle = "#6bff9e";
  ctx.fillRect(0, groundY, canvas.width, 5);
  // Lücke
  ctx.fillStyle = "#14143a";
  ctx.fillRect(300, groundY, 40, 40);
  // Münzen
  ctx.fillStyle = "#ffd75a";
  for (const mx of [90, 120, 150]) { ctx.beginPath(); ctx.arc(mx, groundY - 26, 6, 0, Math.PI * 2); ctx.fill(); }
  // Gegner
  ctx.fillStyle = "#ff6b81";
  ctx.fillRect(210, groundY - 22, 24, 22);
  // Stacheln
  ctx.fillStyle = "#ff6b81";
  ctx.beginPath(); ctx.moveTo(380, groundY); ctx.lineTo(388, groundY - 14); ctx.lineTo(396, groundY); ctx.fill();
  // Plattform
  ctx.fillStyle = "#9d7bff";
  ctx.fillRect(320, groundY - 70, 40, 10);
  // Flagge
  ctx.fillStyle = "#8d8da8";
  ctx.fillRect(440, groundY - 90, 4, 90);
  ctx.fillStyle = "#6bff9e";
  ctx.beginPath(); ctx.moveTo(444, groundY - 90); ctx.lineTo(470, groundY - 80); ctx.lineTo(444, groundY - 70); ctx.fill();
  // Spieler
  ctx.fillStyle = "#ffd75a";
  ctx.fillRect(40, groundY - 26, 20, 26);
}
