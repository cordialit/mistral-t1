// Game-Loop: requestAnimationFrame mit Delta-Time (Sekunden), für alle Spiele gemeinsam.

export class GameLoop {
  /**
   * @param {(dt: number) => void} update  Wird jeden Frame mit Delta-Time aufgerufen.
   * @param {() => void} render            Zeichnet einen Frame.
   */
  constructor(update, render) {
    this.update = update;
    this.render = render;
    this.running = false;
    this.paused = false;
    this._rafId = null;
    this._lastTime = 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this._lastTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      this._rafId = requestAnimationFrame(tick);
      // Delta-Time auf max. 50 ms begrenzen, damit Sprünge nach Tab-Wechsel nicht alles zerreißen
      const dt = Math.min((now - this._lastTime) / 1000, 0.05);
      this._lastTime = now;
      if (!this.paused) this.update(dt);
      this.render();
    };
    this._rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this._rafId !== null) cancelAnimationFrame(this._rafId);
    this._rafId = null;
  }

  togglePause() {
    if (!this.running) return this.paused;
    this.paused = !this.paused;
    return this.paused;
  }

  setPaused(value) {
    this.paused = value;
  }
}
