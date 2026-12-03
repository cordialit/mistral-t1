// Gemfall – Boulder-Dash-Klon (eigenständiger Klon, Originalname wird nicht verwendet).
// Tile-basiertes Grabe-und-Sammel-Spiel mit Felsphysik.

import { LEVELS } from "./levels.js";

const TILE = 24;
const COLS = 40;
const ROWS = 22;

const MOVE_MS = 120;     // Spieler-Schrittweite
const PHYS_MS = 100;     // Physik-Tick (Fallen/Rollen)
const ENEMY_MS = 150;    // Feind-Schrittweite

const SCORE_GEM = 15;
const SCORE_KILL = 25;
const SCORE_TIME_BONUS = 10;

// Erst ab dem 3. Fall (Fallhöhe >= 3 Kacheln in einem durchgehenden Fall) tödlich.
// Untergraben/Tunnelziehen (1–2 Kacheln) blockiert am Spieler und ist nie tödlich.
// Steht der Spieler unter einem ruhenden Objekt, schüttelt es erst WARN_TICKS lang (Vorwarnung).
const KILL_FALL_CHAIN = 3;
const WARN_TICKS = 4; // 4 Physik-Ticks à 100 ms = 400 ms Vorwarnung

const DIRS = [
  { x: 0, y: -1, name: "up" },
  { x: 0, y: 1, name: "down" },
  { x: -1, y: 0, name: "left" },
  { x: 1, y: 0, name: "right" },
];

export const GEMFALL_INFO = {
  title: "Gemfall",
  description: "Grabe dich durch die Höhle, sammle genug Diamanten und erreiche den Ausgang – ohne von Felsen erschlagen zu werden.",
  controls: ["←↑↓→ / WASD", "Esc = Pause"],
  hint: "Sammle die nötigen Diamanten, dann öffnet sich der Ausgang (E). Feinde sind tödlich – Felsen erst ab 3 Kacheln Fallhöhe!",
  instructions: `
    <p><strong>Ziel:</strong> Sammle genügend Diamanten (<strong>*</strong>), damit sich der Ausgang (<strong>E</strong>) öffnet, und erreiche ihn vor Ablauf des Timers.</p>
    <ul>
      <li><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> oder <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> – graben &amp; laufen</li>
      <li><kbd>Esc</kbd> / <kbd>P</kbd> – Pause</li>
      <li>Felsen (<strong>O</strong>) und Diamanten fallen nach unten und rollen von runden Objekten ab</li>
      <li>Von unten berührtst du Felsen (<strong>O</strong>): nichts passiert – erst ein Fall aus <strong>mindestens 3 Kacheln Höhe</strong> ist tödlich</li>
      <li>Stehst du unter einem Fels, <strong>schüttelt er zuerst kurz</strong> (Vorwarnung) – weiche rechtzeitig aus!</li>
      <li><strong>F</strong> = Firefly: explodiert bei Kontakt und zerstört die Umgebung</li>
      <li><strong>B</strong> = Butterfly: seine Explosion verwandelt Felsen in Diamanten</li>
    </ul>
    <p>3 Leben. Timer abgelaufen oder alle Leben verloren = Game Over.</p>`,
  canvasWidth: COLS * TILE,
  canvasHeight: ROWS * TILE,
  hudExtraLabel: "Zeit",
  drawPreview,
};

export function createGemfall(canvas, ctx, services) {
  return new GemfallGame(canvas, ctx, services);
}

class GemfallGame {
  constructor(canvas, ctx, services) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.services = services;
    this.levelIndex = 0;
    this.score = 0;
    this.lives = 3;
    this.running = false;
    this._moveTimer = 0;
    this._physTimer = 0;
    this._enemyTimer = 0;
    this._loadLevel(0);
  }

  start() { this.running = true; this._pushHud(); }
  stop() { this.running = false; }

  _loadLevel(index) {
    this.levelIndex = index;
    const def = LEVELS[index];
    this.grid = def.map.map((row) => row.split(""));
    this.fallChain = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    this.warn = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    this.timeLeft = def.time;
    this.quota = def.quota;
    this.collected = 0;
    this.exitOpen = false;
    this.enemies = [];
    this.explosions = [];
    this._moveTimer = 0;
    this._physTimer = 0;
    this._enemyTimer = 0;
    this._frame = 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = this.grid[y][x];
        if (c === "P") { this.player = { x, y, alive: true }; this.grid[y][x] = " "; }
        if (c === "F" || c === "B") {
          this.enemies.push({ x, y, type: c, dir: Math.floor(Math.random() * 4) });
          this.grid[y][x] = " ";
        }
      }
    }
    this._pushHud();
  }

  _pushHud() {
    this.services.setHud({
      score: this.score,
      level: this.levelIndex + 1,
      lives: this.lives,
      extra: Math.ceil(this.timeLeft),
    });
  }

  update(dt) {
    if (!this.running) return;
    this._frame++;
    const dtMs = dt * 1000;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this._loseLife("Die Zeit ist abgelaufen!");
      return;
    }

    this._moveTimer -= dtMs;
    if (this._moveTimer <= 0) {
      const dir = this._inputDir();
      if (dir) { this._movePlayer(dir); this._moveTimer = MOVE_MS; }
    }

    this._physTimer -= dtMs;
    while (this._physTimer <= 0) {
      this._physicsStep();
      this._physTimer += PHYS_MS;
    }

    this._enemyTimer -= dtMs;
    while (this._enemyTimer <= 0) {
      this._enemyStep();
      this._enemyTimer += ENEMY_MS;
    }

    // Explosionen abklingen lassen
    this.explosions = this.explosions.filter((e) => (e.ttl -= dtMs) > 0);
    this._pushHud();
  }

  _inputDir() {
    const inp = this.services.input;
    for (const d of DIRS) if (inp.isDown(d.name)) return d;
    return null;
  }

  _cell(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "#";
    return this.grid[y][x];
  }
  _set(x, y, c) { if (x >= 0 && y >= 0 && x < COLS && y < ROWS) this.grid[y][x] = c; }

  _playerAt(x, y) { return this.player.alive && this.player.x === x && this.player.y === y; }
  _enemyAt(x, y) { return this.enemies.find((e) => e.x === x && e.y === y); }

  _movePlayer(dir) {
    if (!this.player.alive) return;
    const nx = this.player.x + dir.x;
    const ny = this.player.y + dir.y;
    const c = this._cell(nx, ny);
    if (c === ".") {
      this._set(nx, ny, " ");
      this.player.x = nx; this.player.y = ny;
      this.services.sound.play("dig");
    } else if (c === " ") {
      this.player.x = nx; this.player.y = ny;
    } else if (c === "*") {
      this._set(nx, ny, " ");
      this.player.x = nx; this.player.y = ny;
      this.collected++;
      this.score += SCORE_GEM;
      this.services.sound.play("gem");
      if (this.collected >= this.quota && !this.exitOpen) {
        this.exitOpen = true;
        this.services.sound.play("levelup");
      }
    } else if (c === "E") {
      if (this.exitOpen) { this._levelComplete(); return; }
    } else if (c === "F" || c === "B") {
      // Direkter Kontakt mit Feind im Zielcellensinn (kann hier nicht vorkommen, Feinde laufen frei)
    }
    const enemy = this._enemyAt(this.player.x, this.player.y);
    if (enemy) this._explode(enemy.type, this.player.x, this.player.y);
  }

  _physicsStep() {
    // Von unten nach oben, damit Objekte nicht zweimal pro Tick springen.
    // fallChain[y][x] = bisherige Fallhöhe des Objekts in dieser Kette.
    for (let y = ROWS - 2; y >= 0; y--) {
      for (let x = 0; x < COLS; x++) {
        const c = this.grid[y][x];
        if (c !== "O" && c !== "*") continue;
        const chain = this.fallChain[y][x];
        const below = this._cell(x, y + 1);
        if (below === " ") {
          if (this._playerAt(x, y + 1)) {
            if (chain + 1 >= KILL_FALL_CHAIN) return this._killPlayer();
            // Blockiert am Spieler: Fallkette zurücksetzen, damit Weitergraben nicht aufsummiert
            this.fallChain[y][x] = 0;
            this.warn[y][x] = 0;
            continue; // kurzer Fall auf den Spieler: blockiert, nicht tödlich
          }
          // Vorwarnung: Spieler weiter unten in der Fallrichtung -> erst schütteln
          if (chain === 0 && this._playerBelowInColumn(x, y + 1)) {
            this.warn[y][x]++;
            if (this.warn[y][x] < WARN_TICKS) continue;
          }
          this.warn[y][x] = 0;
          const enemy = this._enemyAt(x, y + 1);
          if (enemy) this._killEnemy(enemy);
          this._set(x, y, " "); this._set(x, y + 1, c);
          this.fallChain[y][x] = 0;
          this.fallChain[y + 1][x] = chain + 1;
        } else if (below === "O" || below === "*") {
          let moved = false;
          for (const side of [-1, 1]) {
            const sx = x + side;
            if (this._cell(sx, y) === " " && this._cell(sx, y + 1) === " ") {
              if (this._playerAt(sx, y + 1)) {
                if (chain + 1 >= KILL_FALL_CHAIN) return this._killPlayer();
                continue; // kurzer Roll auf den Spieler: nicht tödlich
              }
              const enemy = this._enemyAt(sx, y + 1);
              if (enemy) this._killEnemy(enemy);
              this._set(x, y, " "); this._set(sx, y + 1, c);
              this.fallChain[y][x] = 0;
              this.fallChain[y + 1][sx] = chain + 1;
              moved = true;
              break;
            }
          }
          if (!moved) { this.fallChain[y][x] = 0; this.warn[y][x] = 0; }
        } else {
          this.fallChain[y][x] = 0; // liegt auf festem Boden
          this.warn[y][x] = 0;
        }
      }
    }
  }

  // Prüft, ob der Spieler in der Spalte x unterhalb von y steht (in der Fallrichtung)
  _playerBelowInColumn(x, fromY) {
    for (let ty = fromY; ty < ROWS; ty++) {
      if (this._playerAt(x, ty)) return true;
    }
    return false;
  }

  _enemyStep() {
    for (const e of [...this.enemies]) {
      const options = [];
      for (let i = 0; i < 4; i++) {
        const d = DIRS[i];
        const nx = e.x + d.x, ny = e.y + d.y;
        const c = this._cell(nx, ny);
        if (c === " " || this._playerAt(nx, ny)) {
          // Wand folgen: Zellen mit mehr soliden Nachbarn bevorzugen
          let solid = 0;
          for (const dd of DIRS) if (["#", "H", "O", "*"].includes(this._cell(nx + dd.x, ny + dd.y))) solid++;
          options.push({ i, nx, ny, solid, reverse: (i + 2) % 4 === e.dir });
        }
      }
      if (!options.length) continue;
      const forward = options.filter((o) => !o.reverse);
      const pool = forward.length ? forward : options;
      pool.sort((a, b) => b.solid - a.solid);
      const pick = pool[0];
      e.dir = pick.i;
      e.x = pick.nx; e.y = pick.ny;
      if (this._playerAt(e.x, e.y)) this._explode(e.type, e.x, e.y);
    }
  }

  _killEnemy(enemy) {
    this.enemies = this.enemies.filter((e) => e !== enemy);
    this.score += SCORE_KILL;
  }

  _explode(type, x, y) {
    this.services.sound.play("explode");
    this.explosions.push({ x, y, ttl: 400 });
    const R = 2; // Chebyshev-Radius
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const nx = x + dx, ny = y + dy;
        const c = this._cell(nx, ny);
        if (c === "#") continue;
        if (type === "B" && c === "O") { this._set(nx, ny, "*"); continue; }
        if (c === "." || c === "H" || c === "O" || c === "*") this._set(nx, ny, " ");
      }
    }
    // Feinde in der Nähe mitreißen
    for (const e of [...this.enemies]) {
      if (Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= R) {
        this.enemies = this.enemies.filter((en) => en !== e);
        this.score += SCORE_KILL;
      }
    }
    this._killPlayer();
  }

  _killPlayer() {
    if (!this.player.alive) return;
    this.player.alive = false;
    this.services.sound.play("die");
    this._loseLife("Zerquetscht oder explodiert!");
  }

  _loseLife(reason) {
    this.lives--;
    if (this.lives <= 0) {
      this.services.onGameEnd({ win: false, score: this.score, reason });
      return;
    }
    this._loadLevel(this.levelIndex);
  }

  _levelComplete() {
    this.score += Math.ceil(this.timeLeft) * SCORE_TIME_BONUS;
    this.services.sound.play("levelup");
    if (this.levelIndex + 1 >= LEVELS.length) {
      this.services.onGameEnd({ win: true, score: this.score, reason: "Alle 8 Level geschafft!" });
    } else {
      this._loadLevel(this.levelIndex + 1);
    }
  }

  // ---------- Rendering ----------

  render() {
    const { ctx } = this;
    ctx.fillStyle = "#0d0d26";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) this._drawTile(x, y, this.grid[y][x]);
    }
    for (const e of this.enemies) this._drawEnemy(e);
    if (this.player.alive) this._drawPlayer();
    for (const ex of this.explosions) this._drawExplosion(ex);
    if (this.exitOpen) this._drawExitGlow();
  }

  _drawTile(x, y, c) {
    const { ctx } = this;
    // Fallende Objekte schütteln leicht – Warnung vor dem tödlichen Fall
    const jitter = (c === "O" || c === "*") && (this.fallChain[y][x] > 0 || this.warn[y][x] > 0)
      ? ((this._frame % 2) * 4 - 2)
      : 0;
    const px = x * TILE + jitter, py = y * TILE;
    switch (c) {
      case "#":
        ctx.fillStyle = "#3d3d8f"; ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "#5a5ab8"; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        break;
      case "H":
        ctx.fillStyle = "#8a5a3a"; ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "#b07a4e"; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE / 2 - 3);
        ctx.fillRect(px + 3, py + TILE / 2 + 2, TILE - 6, TILE / 2 - 5);
        break;
      case ".":
        ctx.fillStyle = "#5a3d26"; ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = "#6e4c30";
        ctx.fillRect(px + 4, py + 4, 4, 4); ctx.fillRect(px + 14, py + 10, 4, 4);
        ctx.fillRect(px + 8, py + 17, 4, 4);
        break;
      case "O":
        ctx.fillStyle = "#8d8da8"; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = "#b9b9d4"; ctx.fillRect(px + 5, py + 5, 7, 7);
        ctx.fillStyle = "#5f5f7d"; ctx.fillRect(px + 13, py + 13, 6, 6);
        break;
      case "*":
        ctx.fillStyle = "#4fd8ff";
        ctx.beginPath();
        ctx.moveTo(px + TILE / 2, py + 2);
        ctx.lineTo(px + TILE - 4, py + TILE / 2);
        ctx.lineTo(px + TILE / 2, py + TILE - 2);
        ctx.lineTo(px + 4, py + TILE / 2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#bff3ff"; ctx.fillRect(px + TILE / 2 - 2, py + 6, 4, 4);
        break;
      case "E":
        ctx.fillStyle = this.exitOpen ? "#1f7a3a" : "#7a1f2e";
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = "#fff";
        ctx.font = "14px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("E", px + TILE / 2, py + TILE / 2 + 1);
        break;
      default:
        break;
    }
  }

  _drawPlayer() {
    const { ctx } = this;
    const px = this.player.x * TILE, py = this.player.y * TILE;
    ctx.fillStyle = "#ffd75a"; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = "#14143a";
    ctx.fillRect(px + 7, py + 8, 3, 3); ctx.fillRect(px + 14, py + 8, 3, 3);
    ctx.fillRect(px + 8, py + 15, 8, 2);
  }

  _drawEnemy(e) {
    const { ctx } = this;
    const px = e.x * TILE, py = e.y * TILE;
    const color = e.type === "F" ? "#ff6b81" : "#9d7bff";
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, TILE / 2 - 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(px + 6, py + 8, 4, 4); ctx.fillRect(px + 14, py + 8, 4, 4);
    ctx.fillStyle = "#14143a";
    ctx.fillRect(px + 7, py + 9, 2, 2); ctx.fillRect(px + 15, py + 9, 2, 2);
  }

  _drawExplosion(ex) {
    const { ctx } = this;
    const alpha = Math.max(0.2, ex.ttl / 400);
    ctx.fillStyle = `rgba(255, 180, 60, ${alpha})`;
    const px = ex.x * TILE - TILE, py = ex.y * TILE - TILE;
    ctx.fillRect(px, py, TILE * 5, TILE * 5);
  }

  _drawExitGlow() {
    const { ctx } = this;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (this.grid[y][x] === "E") {
        ctx.fillStyle = "rgba(107, 255, 158, 0.25)";
        ctx.fillRect(x * TILE - 4, y * TILE - 4, TILE + 8, TILE + 8);
      }
    }
  }
}

// Statische Miniaturvorschau für die Menü-Karte
function drawPreview(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0d0d26";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const t = 12;
  const rows = [
    "########################################",
    "#......O..................O............#",
    "#..P...OO.................OO...........#",
    "#......................................#",
    "#....*...........OO..............*.....#",
    "#................OO....................#",
    "#..........*..............F.......*....#",
    "#......................................#",
    "#..........O..................O........#",
    "#..............................E.......#",
    "########################################",
  ];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const c = rows[y][x];
      const px = x * t, py = 40 + y * t;
      if (c === "#") { ctx.fillStyle = "#3d3d8f"; ctx.fillRect(px, py, t, t); }
      else if (c === ".") { ctx.fillStyle = "#5a3d26"; ctx.fillRect(px, py, t, t); }
      else if (c === "O") { ctx.fillStyle = "#8d8da8"; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
      else if (c === "*") { ctx.fillStyle = "#4fd8ff"; ctx.fillRect(px + 3, py + 2, t - 6, t - 4); }
      else if (c === "P") { ctx.fillStyle = "#ffd75a"; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
      else if (c === "E") { ctx.fillStyle = "#1f7a3a"; ctx.fillRect(px + 1, py + 1, t - 2, t - 2); }
      else if (c === "F") { ctx.fillStyle = "#ff6b81"; ctx.fillRect(px + 2, py + 2, t - 4, t - 4); }
    }
  }
}
