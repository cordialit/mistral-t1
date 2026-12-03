// SideBreak – Breakout-Variante im Krakout-Stil: Schläger steht seitlich (links),
// der Ball reist primär horizontal zu den Ziegeln auf der rechten Seite.

import { LEVELS } from "./levels.js";

const W = 480;
const H = 640;

const PADDLE_X = 28;
const PADDLE_W = 14;
const PADDLE_H = 90;
const PADDLE_SPEED = 420;

const BALL_R = 8;
const BASE_SPEED = 330;      // Basis-Ballgeschwindigkeit, steigt pro Level
const SPEED_PER_LEVEL = 30;

const BRICK_COLS = 10;
const BRICK_AREA_X = 150;    // linke Kante der Ziegelzone
const BRICK_AREA_W = W - BRICK_AREA_X - 16;
const BRICK_H = 26;
const BRICK_GAP = 4;
const BRICK_TOP = 90;

const POWERUP_SPEED = 130;
const POWERUP_SIZE = 22;

const HP_COLORS = { 1: "#4fd8ff", 2: "#9d7bff", 3: "#ffd75a" };

const POWERUP_TYPES = {
  W: { color: "#4fd8ff", label: "W", text: "Breiter Schläger" },
  L: { color: "#ff6b81", label: "L", text: "Laser" },
  M: { color: "#ffd75a", label: "M", text: "Multiball" },
  S: { color: "#6bff9e", label: "S", text: "Langsamer Ball" },
  "1": { color: "#ffffff", label: "1", text: "Extraleben" },
};

export const SIDEBREAK_INFO = {
  title: "SideBreak",
  description: "Breakout mit Dreh: Der Schläger steht seitlich, der Ball rast quer durch den Raum. Zerschmettere alle Ziegel – mit Power-Ups!",
  controls: ["↑/↓ oder W/S", "Leertaste = Ball starten / Laser", "Esc = Pause"],
  hint: "Triff den Ball mit dem Schläger – der Winkel hängt vom Trefferpunkt ab. Fang die heranfliegenden Power-Ups mit dem Schläger ein!",
  instructions: `
    <p><strong>Ziel:</strong> Zerstöre alle Ziegel des Levels, um in den nächsten zu gelangen. 5 Level, 3 Leben.</p>
    <ul>
      <li><kbd>↑</kbd>/<kbd>↓</kbd> oder <kbd>W</kbd>/<kbd>S</kbd> – Schläger hoch/runter</li>
      <li><kbd>Leertaste</kbd> – Ball losschießen / Laser abfeuern</li>
      <li><kbd>Esc</kbd> / <kbd>P</kbd> – Pause</li>
      <li>Ziegelfarbe = Trefferpunkte: <span style="color:#4fd8ff">cyan 1</span>, <span style="color:#9d7bff">violett 2</span>, <span style="color:#ffd75a">gelb 3</span></li>
      <li>Power-Ups: <strong>W</strong> breiter Schläger, <strong>L</strong> Laser, <strong>M</strong> Multiball, <strong>S</strong> langsamer Ball, <strong>1</strong> Extraleben</li>
    </ul>
    <p>Der Ball ist weg (linke Seite) = Leben verloren.</p>`,
  canvasWidth: W,
  canvasHeight: H,
  hudExtraLabel: "Bälle",
  drawPreview,
};

export function createSidebreak(canvas, ctx, services) {
  return new SidebreakGame(canvas, ctx, services);
}

class SidebreakGame {
  constructor(canvas, ctx, services) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.services = services;
    this.score = 0;
    this.lives = 3;
    this.levelIndex = 0;
    this.running = false;
    this._loadLevel(0);
  }

  start() {
    this.running = true;
    this._serveBall();
    this._pushHud();
  }

  stop() { this.running = false; }

  _loadLevel(index) {
    this.levelIndex = index;
    const def = LEVELS[index];
    this.bricks = [];
    const bw = (BRICK_AREA_W - (BRICK_COLS - 1) * BRICK_GAP) / BRICK_COLS;
    def.rows.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        const hp = parseInt(ch, 10);
        if (hp > 0) {
          this.bricks.push({
            x: BRICK_AREA_X + c * (bw + BRICK_GAP),
            y: BRICK_TOP + r * (BRICK_H + BRICK_GAP),
            w: bw, h: BRICK_H, hp, maxHp: hp,
          });
        }
      });
    });
    this.balls = [];
    this.bullets = [];
    this.powerups = [];
    this.paddle = { y: H / 2 - PADDLE_H / 2, h: PADDLE_H, wide: false, laser: false };
    this._serveBall();
  }

  _ballSpeed() { return BASE_SPEED + this.levelIndex * SPEED_PER_LEVEL; }

  _serveBall() {
    const speed = this._ballSpeed();
    this.balls = [{
      x: PADDLE_X + PADDLE_W + BALL_R + 2,
      y: this.paddle.y + this.paddle.h / 2,
      vx: speed, vy: speed * 0.35, r: BALL_R, stuck: true,
    }];
  }

  _pushHud() {
    this.services.setHud({
      score: this.score,
      level: this.levelIndex + 1,
      lives: this.lives,
      extra: this.balls.length,
    });
  }

  update(dt) {
    if (!this.running) return;
    const inp = this.services.input;

    // Schläger bewegen
    let dy = 0;
    if (inp.isDown("up")) dy -= 1;
    if (inp.isDown("down")) dy += 1;
    this.paddle.y += dy * PADDLE_SPEED * dt;
    this.paddle.y = Math.max(8, Math.min(H - 8 - this.paddle.h, this.paddle.y));

    // Aktion: Ball lösen / Laser feuern
    if (inp.wasPressed("action")) {
      const stuck = this.balls.find((b) => b.stuck);
      if (stuck) { stuck.stuck = false; this.services.sound.play("shoot"); }
      else if (this.paddle.laser) {
        this.bullets.push({ x: PADDLE_X + PADDLE_W, y: this.paddle.y + this.paddle.h / 2, vx: 520 });
        this.services.sound.play("shoot");
      }
    }

    // Bälle
    for (const ball of [...this.balls]) {
      if (ball.stuck) {
        ball.x = PADDLE_X + PADDLE_W + ball.r + 2;
        ball.y = this.paddle.y + this.paddle.h / 2;
        continue;
      }
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // Wände oben/unten/rechts
      if (ball.y - ball.r < 8) { ball.y = 8 + ball.r; ball.vy = Math.abs(ball.vy); }
      if (ball.y + ball.r > H - 8) { ball.y = H - 8 - ball.r; ball.vy = -Math.abs(ball.vy); }
      if (ball.x + ball.r > W - 8) { ball.x = W - 8 - ball.r; ball.vx = -Math.abs(ball.vx); }

      // Schläger-Kollision: Winkel hängt vom Trefferpunkt ab
      if (ball.vx < 0 &&
          ball.x - ball.r <= PADDLE_X + PADDLE_W &&
          ball.x - ball.r >= PADDLE_X - 6 &&
          ball.y + ball.r >= this.paddle.y && ball.y - ball.r <= this.paddle.y + this.paddle.h) {
        const offset = (ball.y - (this.paddle.y + this.paddle.h / 2)) / (this.paddle.h / 2); // -1..1
        const speed = Math.hypot(ball.vx, ball.vy);
        const angle = offset * (Math.PI / 3); // max 60°
        ball.vx = Math.abs(speed * Math.cos(angle));
        ball.vy = speed * Math.sin(angle);
        ball.x = PADDLE_X + PADDLE_W + ball.r + 0.5;
        this.services.sound.play("hit");
      }

      // Ball verloren (linke Seite)
      if (ball.x + ball.r < 0) {
        this.balls = this.balls.filter((b) => b !== ball);
      }

      // Ziegel-Kollision
      for (const br of this.bricks) {
        if (ball.x + ball.r > br.x && ball.x - ball.r < br.x + br.w &&
            ball.y + ball.r > br.y && ball.y - ball.r < br.y + br.h) {
          // Seite bestimmen (einfach: kleinste Eindringtiefe)
          const overlapL = ball.x + ball.r - br.x;
          const overlapR = br.x + br.w - (ball.x - ball.r);
          const overlapT = ball.y + ball.r - br.y;
          const overlapB = br.y + br.h - (ball.y - ball.r);
          const minX = Math.min(overlapL, overlapR);
          const minY = Math.min(overlapT, overlapB);
          if (minX < minY) ball.vx = -ball.vx; else ball.vy = -ball.vy;
          this._hitBrick(br);
          break;
        }
      }
    }

    if (this.balls.length === 0) { this._loseLife(); return; }

    // Laser-Geschosse
    for (const b of [...this.bullets]) {
      b.x += b.vx * dt;
      if (b.x > W) { this.bullets = this.bullets.filter((x) => x !== b); continue; }
      for (const br of this.bricks) {
        if (b.x > br.x && b.x < br.x + br.w && b.y > br.y && b.y < br.y + br.h) {
          this._hitBrick(br);
          this.bullets = this.bullets.filter((x) => x !== b);
          break;
        }
      }
    }

    // Power-Ups treiben nach links zum Schläger und werden dort eingesammelt
    for (const p of [...this.powerups]) {
      p.x -= POWERUP_SPEED * dt;
      if (p.x < -POWERUP_SIZE) { this.powerups = this.powerups.filter((x) => x !== p); continue; }
      if (p.x + POWERUP_SIZE / 2 > PADDLE_X && p.x - POWERUP_SIZE / 2 < PADDLE_X + PADDLE_W &&
          p.y + POWERUP_SIZE / 2 > this.paddle.y && p.y - POWERUP_SIZE / 2 < this.paddle.y + this.paddle.h) {
        this._applyPowerup(p.type);
        this.powerups = this.powerups.filter((x) => x !== p);
      }
    }

    // Level geschafft?
    if (this.bricks.length === 0) this._levelComplete();
    this._pushHud();
  }

  _hitBrick(br) {
    br.hp--;
    this.services.sound.play("brick");
    if (br.hp <= 0) {
      this.bricks = this.bricks.filter((b) => b !== br);
      this.score += br.maxHp * 50;
      this._maybeSpawnPowerup(br);
    } else {
      this.score += 10;
    }
  }

  _maybeSpawnPowerup(br) {
    if (Math.random() > 0.28) return;
    const types = Object.keys(POWERUP_TYPES);
    const type = types[Math.floor(Math.random() * types.length)];
    this.powerups.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, type });
  }

  _applyPowerup(type) {
    const s = this.services.sound;
    if (type === "W") { this.paddle.h = PADDLE_H * 1.6; this.paddle.wide = true; }
    else if (type === "L") { this.paddle.laser = true; }
    else if (type === "M") {
      const extra = [];
      for (const ball of this.balls) {
        if (ball.stuck) continue;
        const speed = Math.hypot(ball.vx, ball.vy);
        for (const sign of [-1, 1]) {
          extra.push({ x: ball.x, y: ball.y, vx: ball.vx, vy: sign * speed * 0.6, r: ball.r, stuck: false });
        }
      }
      this.balls.push(...extra);
    }
    else if (type === "S") {
      for (const ball of this.balls) {
        const f = 0.7;
        ball.vx *= f; ball.vy *= f;
      }
    }
    else if (type === "1") { this.lives++; }
    s.play("powerup");
  }

  _loseLife() {
    this.lives--;
    this.services.sound.play("die");
    if (this.lives <= 0) {
      this.services.onGameEnd({ win: false, score: this.score, reason: "Alle Leben verloren." });
      return;
    }
    this.paddle.h = PADDLE_H; this.paddle.wide = false; this.paddle.laser = false;
    this.powerups = []; this.bullets = [];
    this._serveBall();
  }

  _levelComplete() {
    this.score += 500 + this.lives * 100;
    this.services.sound.play("levelup");
    if (this.levelIndex + 1 >= LEVELS.length) {
      this.services.onGameEnd({ win: true, score: this.score, reason: "Alle 5 Level geschafft!" });
    } else {
      this._loadLevel(this.levelIndex + 1);
    }
  }

  // ---------- Rendering ----------

  render() {
    const { ctx } = this;
    ctx.fillStyle = "#0d0d26";
    ctx.fillRect(0, 0, W, H);

    // Spielfeld-Rahmen
    ctx.strokeStyle = "#3d3d8f";
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    // Ziegel
    for (const br of this.bricks) {
      ctx.fillStyle = HP_COLORS[br.hp] || "#888";
      ctx.fillRect(br.x, br.y, br.w, br.h);
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(br.x, br.y, br.w, 4);
    }

    // Schläger
    ctx.fillStyle = this.paddle.laser ? "#ff6b81" : "#4fd8ff";
    ctx.fillRect(PADDLE_X, this.paddle.y, PADDLE_W, this.paddle.h);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(PADDLE_X, this.paddle.y, PADDLE_W, 6);

    // Bälle
    ctx.fillStyle = "#ffffff";
    for (const ball of this.balls) {
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Laser-Geschosse
    ctx.fillStyle = "#ff6b81";
    for (const b of this.bullets) ctx.fillRect(b.x - 8, b.y - 2, 16, 4);

    // Power-Ups
    for (const p of this.powerups) {
      const info = POWERUP_TYPES[p.type];
      ctx.fillStyle = info.color;
      ctx.fillRect(p.x - POWERUP_SIZE / 2, p.y - POWERUP_SIZE / 2, POWERUP_SIZE, POWERUP_SIZE);
      ctx.fillStyle = "#0d0d26";
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(info.label, p.x, p.y + 1);
    }
  }
}

// Statische Miniaturvorschau für die Menü-Karte
function drawPreview(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0d0d26";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#3d3d8f";
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
  const cols = ["#4fd8ff", "#9d7bff", "#ffd75a"];
  const layout = ["..11111...", "..12221...", "..11111...", "..22222...", "..22222..."];
  const bw = 30, bh = 16, x0 = 150, y0 = 60;
  layout.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const hp = parseInt(ch, 10);
      if (hp > 0) {
        ctx.fillStyle = cols[hp - 1];
        ctx.fillRect(x0 + c * (bw + 4), y0 + r * (bh + 4), bw, bh);
      }
    });
  });
  ctx.fillStyle = "#4fd8ff";
  ctx.fillRect(28, 150, 14, 70);
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(70, 185, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd75a";
  ctx.fillRect(300, 220, 18, 18);
}
