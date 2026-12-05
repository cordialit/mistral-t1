// Gemfall – Controller: verbindet den reinen Simulationskern (engine.js) mit
// Game-Loop (Akkumulator, 150 ms pro Runde), Input, Sound, HUD und Rendering.

import { createState, step, ROUND_MS } from "./engine.js";
import { LEVELS } from "./levels.js";
import { drawState, drawPreview, CELL, SCALE, VIEW_W, VIEW_H } from "./renderer.js";

export const GEMFALL_INFO = {
  title: "Gemfall",
  description: "Grabe dich durch die Höhle, sammle genug Diamanten und erreiche den Ausgang – im Takt von 1984.",
  controls: ["←↑↓→ / WASD", "Leertaste + Richtung = Schnappen", "Esc = Pause"],
  hint: "Diamanten sammeln, dann öffnet sich der Ausgang (X). Von unten anstoßen schadet nicht – nur AUFPRALL aus der Höhe ist tödlich!",
  instructions: `
    <p><strong>Ziel:</strong> Sammle die nötigen Diamanten (<strong>*</strong>), damit sich der Ausgang (<strong>X</strong>) öffnet, und erreiche ihn vor Ablauf der Zeit.</p>
    <ul>
      <li><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> oder <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> – graben &amp; laufen (1 Zelle pro Runde)</li>
      <li><kbd>Leertaste</kbd> + Richtung – <strong>Schnappen</strong>: Nachbarfeld freigraben oder Diamant nehmen, ohne dich zu bewegen</li>
      <li><kbd>Esc</kbd> / <kbd>P</kbd> – Pause</li>
      <li>Felsen (<strong>O</strong>) und Diamanten fallen und rollen von runden Objekten (Ziegel, stehende Felsen/Diamanten) ab</li>
      <li>Von unten an einen Felsen stoßen: <strong>nichts passiert</strong> – erst der Aufprall eines fallenden Objekts ist tödlich</li>
      <li>Stehenden Felsen horizontal <strong>schieben</strong> (Zufallschance pro Runde)</li>
      <li>Gegner patrouillieren im 2-Runden-Takt und explodieren erst, wenn sie <strong>ins deine Feld einrücken</strong> (oder du in ihres) – bloße Nachbarschaft ist sicher: Timing ist alles! Diamanten neben Gegnern holst du im richtigen Moment</li>
      <li><strong>F</strong> = Firefly (explodiert zu LEER), <strong>B</strong> = Butterfly (explodiert zu 9 Diamanten – Butterfly-Fabrik!)</li>
      <li>Unter 10 s Restzeit: Warnton pro Sekunde</li>
    </ul>
    <p>3 Leben. Zeit abgelaufen oder Explosion = Leben verloren.</p>`,
  canvasWidth: VIEW_W * CELL * SCALE,
  canvasHeight: VIEW_H * CELL * SCALE,
  hudExtraLabel: "Status",
  drawPreview,
};

const EVENT_SOUNDS = {
  fall: "hit",
  hit: "hit",
  dig: "dig",
  gem: "gem",
  push: "brick",
  explosion: "explode",
  playerDied: "die",
  exitOpen: "levelup",
  warn: "click",
  timeUp: "lose",
  clear: "win",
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
    this._acc = 0;
    this.cam = { x: 0, y: 0 };
    this._lastRender = 0;
    this._loadLevel(0);
  }

  _loadLevel(index) {
    this.levelIndex = index;
    this.state = createState(LEVELS[index], {
      seed: 1000 + index * 77,
      score: this.score,
      levelIndex: index,
    });
    this._snapCam();
  }

  // Kamera hart auf den Spieler zentrieren (z. B. nach Levelwechsel)
  _snapCam() {
    const s = this.state;
    if (s.px < 0) return;
    this.cam.x = Math.max(0, Math.min(s.px - VIEW_W / 2 + 0.5, s.cols - VIEW_W));
    this.cam.y = Math.max(0, Math.min(s.py - VIEW_H / 2 + 0.5, s.rows - VIEW_H));
  }

  start() { this.running = true; this._pushHud(); }
  stop() { this.running = false; }

  _readDir() {
    const inp = this.services.input;
    let h = null, v = null;
    if (inp.isDown("left")) h = 3;
    if (inp.isDown("right")) h = 1;
    if (inp.isDown("up")) v = 0;
    if (inp.isDown("down")) v = 2;
    return h !== null ? h : v; // bei Schrägeingabe gewinnt horizontal
  }

  update(dt) {
    if (!this.running) return;
    // Akkumulator: feste Runden à 150 ms, Logik ohne Delta-Zeit
    this._acc += dt * 1000;
    while (this._acc >= ROUND_MS) {
      this._acc -= ROUND_MS;
      const beforeX = this.state.px, beforeY = this.state.py;
      this.state.inputDir = this._readDir();
      this.state.snap = this.services.input.isDown("action"); // Leertaste + Richtung = Schnappen
      step(this.state);
      if (this.state.px !== beforeX || this.state.py !== beforeY) {
        this.state.lastMoveRound = this.state.round; // für die Laufanimation
        this.state.animDir = this.state.inputDir;
      }
      this._drainEvents();
      if (this.state.phase !== "play") { this._handlePhase(); break; }
    }
    this._pushHud();
  }

  _drainEvents() {
    for (const e of this.state.events) {
      const s = EVENT_SOUNDS[e.type];
      if (s) this.services.sound.play(s);
      if (e.type === "dig") this.state.lastDigRound = this.state.round; // Grab-Animation
    }
    this.state.events.length = 0;
  }

  _handlePhase() {
    const s = this.state;
    if (s.phase === "dead") {
      this.score = s.score;
      this.lives--;
      if (this.lives <= 0) {
        this.services.onGameEnd({
          win: false,
          score: this.score,
          reason: s.deadReason === "time" ? "Zeit abgelaufen" : "Explosion",
        });
      } else {
        this._loadLevel(this.levelIndex); // Level neu starten
      }
    } else if (s.phase === "clear") {
      this.score = s.score;
      if (this.levelIndex + 1 >= LEVELS.length) {
        this.services.onGameEnd({ win: true, score: this.score, reason: "Alle 8 Level geschafft!" });
      } else {
        this._loadLevel(this.levelIndex + 1);
      }
    }
  }

  _pushHud() {
    const s = this.state;
    this.services.setHud({
      score: s.score,
      level: this.levelIndex + 1,
      lives: this.lives,
      extra: `💎 ${s.collected}/${s.benoetigt} · ⏱ ${Math.max(0, Math.ceil(s.timeLeft / 1000))}s`,
    });
  }

  render() {
    this.ctx.imageSmoothingEnabled = false;
    // Weiches Kamera-Following (render-frame-basiert, unabhängig vom 150-ms-Takt)
    const now = performance.now();
    const dt = this._lastRender ? Math.min(0.05, (now - this._lastRender) / 1000) : 0;
    this._lastRender = now;
    const s = this.state;
    if (s.px >= 0) {
      const tx = Math.max(0, Math.min(s.px + 0.5 - VIEW_W / 2, s.cols - VIEW_W));
      const ty = Math.max(0, Math.min(s.py + 0.5 - VIEW_H / 2, s.rows - VIEW_H));
      const k = 1 - Math.pow(0.001, dt); // weiches Nachziehen
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
    }
    drawState(this.ctx, s, this.cam, now);
  }
}
