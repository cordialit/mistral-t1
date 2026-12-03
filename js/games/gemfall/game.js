// Gemfall – Controller: verbindet den reinen Simulationskern (engine.js) mit
// Game-Loop (Akkumulator, 150 ms pro Runde), Input, Sound, HUD und Rendering.

import { createState, step, ROUND_MS } from "./engine.js";
import { LEVELS } from "./levels.js";
import { drawState, drawPreview, CELL, SCALE } from "./renderer.js";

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
      <li>Gegner neben dir explodieren sofort. Befreie sie per Schnappen aus sicherem Abstand – dann geistern sie durch deine Gänge</li>
      <li><strong>F</strong> = Firefly (explodiert zu LEER), <strong>B</strong> = Butterfly (explodiert zu 9 Diamanten – Butterfly-Fabrik!)</li>
      <li>Unter 10 s Restzeit: Warnton pro Sekunde</li>
    </ul>
    <p>3 Leben. Zeit abgelaufen oder Explosion = Leben verloren.</p>`,
  canvasWidth: 40 * CELL * SCALE,
  canvasHeight: 22 * CELL * SCALE,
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
    this._loadLevel(0);
  }

  _loadLevel(index) {
    this.levelIndex = index;
    this.state = createState(LEVELS[index], {
      seed: 1000 + index * 77,
      score: this.score,
      levelIndex: index,
    });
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
      this.state.inputDir = this._readDir();
      this.state.snap = this.services.input.isDown("action"); // Leertaste + Richtung = Schnappen
      step(this.state);
      this._drainEvents();
      if (this.state.phase !== "play") { this._handlePhase(); break; }
    }
    this._pushHud();
  }

  _drainEvents() {
    for (const e of this.state.events) {
      const s = EVENT_SOUNDS[e.type];
      if (s) this.services.sound.play(s);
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
    drawState(this.ctx, this.state, this.canvas);
  }
}
