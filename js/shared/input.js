// Gemeinsames Input-Handling: Tastatur (Pfeiltasten/WASD/Leerzeichen) + Touch-Buttons.
// Alle Spiele lesen denselben Satz von „Aktionen" aus.

const KEY_MAP = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  Space: "action", Enter: "action",
  Escape: "pause", KeyP: "pause",
};

export class Input {
  constructor() {
    this._down = new Set();      // gerade gehaltene Aktionen
    this._pressed = new Set();   // in diesem Frame neu gedrückt (wird nach update() geleert)
    this._listeners = { press: [], release: [] };

    window.addEventListener("keydown", (e) => {
      const action = KEY_MAP[e.code];
      if (!action) return;
      if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
      if (!this._down.has(action)) {
        this._pressed.add(action);
        this._listeners.press.forEach((fn) => fn(action));
      }
      this._down.add(action);
    });
    window.addEventListener("keyup", (e) => {
      const action = KEY_MAP[e.code];
      if (!action) return;
      this._down.delete(action);
      this._listeners.release.forEach((fn) => fn(action));
    });
    window.addEventListener("blur", () => this._down.clear());
  }

  isDown(action) { return this._down.has(action); }
  wasPressed(action) { return this._pressed.has(action); }
  onPress(fn) { this._listeners.press.push(fn); }
  onRelease(fn) { this._listeners.release.push(fn); }

  /** Wird einmal pro Frame vom Spiel aufgerufen, um „neu gedrückt" zurückzusetzen. */
  endFrame() { this._pressed.clear(); }

  /**
   * Verbindet die On-Screen-Touch-Buttons (data-key-Attribute) mit dem Input.
   * @param {HTMLElement} container  Element, das die .tbtn-Buttons enthält.
   */
  attachTouchControls(container) {
    const buttons = container.querySelectorAll(".tbtn");
    buttons.forEach((btn) => {
      const code = btn.dataset.key;
      const action = KEY_MAP[code];
      if (!action) return;
      const press = (e) => {
        e.preventDefault();
        btn.classList.add("pressed");
        if (!this._down.has(action)) {
          this._pressed.add(action);
          this._listeners.press.forEach((fn) => fn(action));
        }
        this._down.add(action);
      };
      const release = (e) => {
        e.preventDefault();
        btn.classList.remove("pressed");
        this._down.delete(action);
        this._listeners.release.forEach((fn) => fn(action));
      };
      btn.addEventListener("touchstart", press, { passive: false });
      btn.addEventListener("touchend", release, { passive: false });
      btn.addEventListener("touchcancel", release, { passive: false });
      btn.addEventListener("mousedown", press);
      btn.addEventListener("mouseup", release);
      btn.addEventListener("mouseleave", (e) => { if (btn.classList.contains("pressed")) release(e); });
    });
    // Touch-Geräte zeigen die Steuerung, Desktop nicht
    if (window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window) {
      container.classList.remove("hidden");
    }
  }
}
