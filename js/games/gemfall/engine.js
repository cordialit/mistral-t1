// Gemfall – reiner Simulationskern (Boulder-Dash-Klon).
// Diskrete, rundenbasierte Grid-Simulation: KEIN DOM-Zugriff, keine Delta-Zeit in der Logik.
// Eine Runde = 150 ms. step(state) führt genau eine Runde aus. Headless testbar (siehe test.mjs).

export const ROUND_MS = 150;

// Zell-Typen
export const T = {
  LEER: 0, ERDE: 1, FELSEN: 2, DIAMANT: 3, ZIEGEL: 4, STAHL: 5,
  AUSGANG: 6, SPIELER: 7, FIREFLY: 8, BUTTERFLY: 9, EXPLOSION: 10,
};

export const ROCK_STEHEND = 0;
export const ROCK_FALLEND = 1;

// Richtungen: 0 oben, 1 rechts, 2 unten, 3 links
export const DIRS = [
  { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 },
];

// Seedbarer PRNG (mulberry32) für deterministische Tests
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cell = (t, extra = {}) => ({ t, ...extra });
export const isLeer = (c) => c.t === T.LEER;

// RUND (davon kann abgerollt werden): Ziegelwand, stehender Felsen, stehender Diamant
export function isRund(c) {
  return c.t === T.ZIEGEL ||
    ((c.t === T.FELSEN || c.t === T.DIAMANT) && c.rock === ROCK_STEHEND);
}
// EXPLOSIV bei Aufprall eines fallenden Objekts: Spieler, Firefly, Butterfly
export function isExplosiv(c) {
  return c.t === T.SPIELER || c.t === T.FIREFLY || c.t === T.BUTTERFLY;
}

/**
 * Erzeugt den Simulations-State aus einer Level-Definition.
 * level: { map: string[], zeit, benoetigt, wert, bonuswert }
 * opts:  { seed, score, lives, levelIndex }
 */
export function createState(level, opts = {}) {
  const rows = level.map.length;
  const cols = level.map[0].length;
  const grid = [];
  let px = -1, py = -1, exit = null;
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      const ch = level.map[y][x];
      switch (ch) {
        case " ": row.push(cell(T.LEER)); break;
        case ".": row.push(cell(T.ERDE)); break;
        case "O": row.push(cell(T.FELSEN, { rock: ROCK_STEHEND })); break;
        case "*": row.push(cell(T.DIAMANT, { rock: ROCK_STEHEND })); break;
        case "#": row.push(cell(T.ZIEGEL)); break;
        case "S": row.push(cell(T.STAHL)); break;
        case "X": row.push(cell(T.AUSGANG)); exit = { x, y }; break;
        case "P": row.push(cell(T.SPIELER)); px = x; py = y; break;
        case "F": row.push(cell(T.FIREFLY, { dir: 3 })); break;   // startet nach links
        case "B": row.push(cell(T.BUTTERFLY, { dir: 2 })); break; // startet nach unten
        default: row.push(cell(T.LEER)); break;
      }
    }
    grid.push(row);
  }
  return {
    cols, rows, grid, px, py, exit,
    collected: 0,
    benoetigt: level.benoetigt,
    wert: level.wert ?? 10,
    bonuswert: level.bonuswert ?? 15,
    timeLeft: (level.zeit ?? 200) * 1000,
    exitOpen: false,
    flash: 0,               // weißer Blitz beim Öffnen des Ausgangs (in Runden)
    score: opts.score ?? 0,
    levelIndex: opts.levelIndex ?? 0,
    phase: "play",          // play | dead | clear
    deadReason: null,       // explosion | time
    round: 0,
    rng: mulberry32(opts.seed ?? 1),
    inputDir: null,         // 0-3, wird vor jedem step vom Controller gesetzt
    snap: false,            // true = Schnappen: Nachbarfeld freigraben/einsammeln, ohne sich zu bewegen
    events: [],             // Sound-/Steuer-Events dieser Runde
    handled: null,          // Delay-States: in dieser Runde bereits gehandelt
    opened: null,           // vom Spieler in dieser Runde geräumte Zellen (für Gegner noch gesperrt)
    lastWarnSec: null,
  };
}

/** Führt genau eine Simulationsrunde aus (Scan: oben→unten, links→rechts). */
export function step(state) {
  state.round++;
  state.handled = Array.from({ length: state.rows }, () => new Array(state.cols).fill(false));
  state.opened = Array.from({ length: state.rows }, () => new Array(state.cols).fill(false));
  const g = state.grid;
  const at = (x, y) => (x < 0 || y < 0 || x >= state.cols || y >= state.rows)
    ? cell(T.STAHL)
    : g[y][x];

  // 5.1 (geändert): Bloße Nachbarschaft tötet NICHT – Gegner explodieren erst, wenn sie
  // tatsächlich in das Spieler-Feld einrücken (oder der Spieler in das Gegner-Feld läuft).
  // Dadurch sind Diamanten neben Gegnern per Timing holbar.
  for (let y = 0; y < state.rows; y++) {
    for (let x = 0; x < state.cols; x++) {
      if (state.handled[y][x]) continue;
      const c = g[y][x];
      if (c.t === T.FELSEN || c.t === T.DIAMANT) rockStep(state, x, y, c, at);
      else if (c.t === T.SPIELER) playerStep(state, x, y, c, at);
      else if (c.t === T.FIREFLY || c.t === T.BUTTERFLY) enemyStep(state, x, y, c, at);
      else if (c.t === T.EXPLOSION) explosionStep(state, x, y, c);
    }
  }

  // Zeit läuft in Runden-Schritten herunter
  state.timeLeft -= ROUND_MS;
  const sec = Math.ceil(state.timeLeft / 1000);
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    if (state.phase === "play") {
      state.phase = "dead";
      state.deadReason = "time";
      state.events.push({ type: "timeUp" });
    }
  } else if (sec < 10 && sec !== state.lastWarnSec) {
    state.lastWarnSec = sec;
    state.events.push({ type: "warn" });
  }
  if (state.flash > 0) state.flash--;
}

// ---------- Felsen & Diamanten (identische Regeln, Teil 3) ----------

function rockStep(state, x, y, c, at) {
  const g = state.grid;
  const below = at(x, y + 1);

  const moveTo = (nx, ny, fallend) => {
    c.rock = fallend ? ROCK_FALLEND : ROCK_STEHEND;
    g[ny][nx] = c;
    g[y][x] = cell(T.LEER);
    state.handled[ny][nx] = true; // Zielzelle: in dieser Runde bereits gehandelt
  };

  // 3.4 Rollen (gilt für stehende UND fallende Objekte); links hat Vorrang
  const tryRoll = () => {
    if (at(x - 1, y).t === T.LEER && at(x - 1, y + 1).t === T.LEER) { moveTo(x - 1, y + 1, true); return true; }
    if (at(x + 1, y).t === T.LEER && at(x + 1, y + 1).t === T.LEER) { moveTo(x + 1, y + 1, true); return true; }
    return false;
  };

  if (c.rock === ROCK_FALLEND) {
    if (below.t === T.LEER) { moveTo(x, y + 1, true); return; }               // 3.2
    if (isExplosiv(below)) {                                                    // 3.3a
      g[y][x] = cell(T.LEER); // der Felsen wird in der Explosion vernichtet
      explode(state, x, y + 1, below.t);
      return;
    }
    if (isRund(below)) {                                                        // 3.3b → 3.4
      if (tryRoll()) return;
      state.events.push({ type: "hit" });
      c.rock = ROCK_STEHEND;                                                     // 3.3c
      return;
    }
    state.events.push({ type: "hit" });                                         // 3.3c: prallt ab wie auf Erde
    c.rock = ROCK_STEHEND;
    return;
  }

  // STEHEND
  if (below.t === T.LEER) { state.events.push({ type: "fall" }); moveTo(x, y + 1, true); return; } // 3.1
  if (isRund(below)) { tryRoll(); } // 3.4 (stehend rollt ohne Sound)
  // sonst: bleibt stehen (auch wenn SPIELER darunter – von unten berühren = nichts, Teil 3.5/4)
}

// ---------- Spieler (Teil 4) ----------

function playerStep(state, x, y, c, at) {
  const dir = state.inputDir;
  if (dir === null || dir === undefined) return;
  const d = DIRS[dir];
  const nx = x + d.x, ny = y + d.y;
  const target = at(nx, ny);
  const g = state.grid;

  const move = () => {
    g[ny][nx] = c;
    g[y][x] = cell(T.LEER);
    state.opened[y][x] = true; // Gegner rücken erst nächste Runde in die verlassene Zelle
    state.px = nx; state.py = ny;
    state.handled[ny][nx] = true;
  };

  // Schnappen (Aktion + Richtung): Erde graben / Diamant nehmen, Spieler bleibt stehen.
  // So lassen sich eingeschlossene Gegner aus sicherem Abstand befreien.
  if (state.snap) {
    if (target.t === T.ERDE) {
      state.events.push({ type: "dig" });
      g[ny][nx] = cell(T.LEER);
      state.opened[ny][nx] = true;
      freeEnemiesNear(state, nx, ny);
    } else if (target.t === T.DIAMANT) {
      collectGem(state);
      g[ny][nx] = cell(T.LEER);
      state.opened[ny][nx] = true;
    }
    return;
  }

  if (target.t === T.LEER) { move(); return; }                                  // 4.2 LEER
  if (target.t === T.ERDE) { state.events.push({ type: "dig" }); freeEnemiesNear(state, nx, ny); move(); return; } // 4.2 ERDE graben
  if (target.t === T.DIAMANT) {                                                 // 4.2 Diamant (stehend ODER fallend, 3.6)
    collectGem(state);
    move();
    return;
  }
  if (target.t === T.AUSGANG) {                                                 // 4.2 Ausgang
    if (state.exitOpen) {
      state.score += Math.max(0, Math.ceil(state.timeLeft / 1000));             // 7.2 Restzeit-Bonus
      state.phase = "clear";
      state.events.push({ type: "clear" });
    }
    return; // geschlossener Ausgang blockiert
  }
  if (target.t === T.FELSEN && target.rock === ROCK_STEHEND && d.y === 0) {     // 4.2 Schieben (nur horizontal)
    const bx = x + 2 * d.x;
    if (at(bx, y).t === T.LEER) {
      if (Math.floor(state.rng() * 8) === 0) {                                  // 1/8-Chance pro Runde
        state.events.push({ type: "push" });
        g[y][bx] = target;
        state.handled[y][bx] = true; // versetzter Felsen diese Runde nicht erneut bewegen
        move(); // Spieler rückt nach
      }
    }
    return;
  }
  if (target.t === T.FIREFLY || target.t === T.BUTTERFLY) {                    // 4.3b: Spieler läuft in Gegner -> Explosion
    explode(state, nx, ny, target.t);
    return;
  }
  // Wände, Explosion, fallender Felsen: keine Bewegung
}

function collectGem(state) {
  state.collected++;
  state.score += state.collected <= state.benoetigt ? state.wert : state.bonuswert;
  state.events.push({ type: "gem" });
  if (!state.exitOpen && state.collected >= state.benoetigt) {                  // 7.2 Ausgang öffnet sich
    state.exitOpen = true;
    state.flash = 8;
    state.events.push({ type: "exitOpen" });
  }
}

// ---------- Firefly & Butterfly (Teil 5) ----------

// Gegner in der Nähe einer frisch gegrabenen Zelle werden frei: sie geistern danach
// durch die Gänge (Zufalls-Schritt statt reiner Hand-Regel, auch in frisch gegrabene Zellen)
function freeEnemiesNear(state, x, y) {
  for (let yy = 0; yy < state.rows; yy++) {
    for (let xx = 0; xx < state.cols; xx++) {
      const c = state.grid[yy][xx];
      if ((c.t === T.FIREFLY || c.t === T.BUTTERFLY) && !c.free &&
          Math.max(Math.abs(xx - x), Math.abs(yy - y)) <= 2) {
        c.free = true;
        state.events.push({ type: "enemyFree" });
      }
    }
  }
}

function enemyStep(state, x, y, c, at) {
  // Gegner patrouillieren nur jede 2. Runde (300 ms) – langsamer, nicht hinterherrennen
  if (state.round % 2 === 0) return;
  // Freie Gegner geistern: mit 35% Zufalls-Schritt durch alle LEER-Zellen (inkl. frisch gegraben)
  if (c.free && state.rng() < 0.35) {
    const opts = [];
    for (let i = 0; i < 4; i++) {
      const t = at(x + DIRS[i].x, y + DIRS[i].y).t;
      if (t === T.LEER || t === T.SPIELER) opts.push(i);
    }
    if (opts.length) {
      const i = opts[Math.floor(state.rng() * opts.length)];
      c.dir = i;
      moveEnemyLocal(state, x, y, c, x + DIRS[i].x, y + DIRS[i].y);
      return;
    }
  }
  // Begehbar = LEER (nicht gerade erst vom Spieler geräumt) oder SPIELER (Einrücken = Explosion)
  const free = (fx, fy) => {
    const t = at(fx, fy).t;
    return t === T.SPIELER || (t === T.LEER && !(state.opened[fy] && state.opened[fy][fx]));
  };
  const isFly = c.t === T.FIREFLY;
  const sideDir = isFly ? (c.dir + 3) % 4 : (c.dir + 1) % 4; // Firefly: links, Butterfly: rechts
  const side = DIRS[sideDir];
  const ahead = DIRS[c.dir];
  const moveEnemy = (nx, ny) => moveEnemyLocal(state, x, y, c, nx, ny);
  if (free(x + side.x, y + side.y)) { c.dir = sideDir; moveEnemy(x + side.x, y + side.y); } // 5.2/5.3: seitlich abbiegen
  else if (free(x + ahead.x, y + ahead.y)) { moveEnemy(x + ahead.x, y + ahead.y); }         // geradeaus
  else { c.dir = isFly ? (c.dir + 1) % 4 : (c.dir + 3) % 4; }                                          // 90° drehen, 1 Runde Pause
}

function moveEnemyLocal(state, x, y, c, nx, ny) {
  const g = state.grid;
  if (g[ny][nx].t === T.SPIELER) {             // 5.1 (geändert): Einrücken ins Spieler-Feld = Explosion
    explode(state, nx, ny, c.t);
    return;
  }
  g[ny][nx] = c;
  g[y][x] = cell(T.LEER);
  state.handled[ny][nx] = true;
}

// ---------- Explosionen (Teil 6) ----------

function explode(state, cx, cy, victimType, fixedStage) {
  // 5.4/6.2: Firefly (und Spieler) explodieren zu LEER, Butterfly zu DIAMANTEN
  const etype = victimType === T.BUTTERFLY ? "diamant" : "leer";
  state.events.push({ type: "explosion" });
  let playerDied = false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) continue;
      const c = state.grid[ny][nx];
      if (c.t === T.STAHL || c.t === T.AUSGANG) continue; // 6.2: nur Stahlwand & Ausgang unzerstörbar
      if (c.t === T.SPIELER) { playerDied = true; state.px = -1; state.py = -1; }
      // 6.6: Zellen oberhalb/links der Mitte bekommen direkt Stufe 1,
      // damit am Rundenende alle Stufe 1 haben (scanrichtungs-bedingt)
      const stage = fixedStage ?? ((dy < 0 || (dy === 0 && dx < 0)) ? 1 : 0);
      state.grid[ny][nx] = cell(T.EXPLOSION, { stage, etype });
    }
  }
  if (playerDied) { // 6.3: Kettenexplosionen gibt es nicht, der Spieler stirbt hier direkt
    state.phase = "dead";
    state.deadReason = "explosion";
    state.events.push({ type: "playerDied" });
  }
}

function explosionStep(state, x, y, c) {
  // 6.4: Stufe steigt pro Runde um 1; nach Stufe 4 Endzustand (LEER oder stehender DIAMANT)
  if (c.stage >= 4) {
    if (c.etype === "diamant") state.grid[y][x] = cell(T.DIAMANT, { rock: ROCK_STEHEND });
    else state.grid[y][x] = cell(T.LEER);
  } else {
    c.stage++;
  }
}
