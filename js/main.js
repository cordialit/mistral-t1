// Hauptmodul: Menü, Navigation zwischen den Spielen, Overlays (Anleitung, Pause,
// Game Over / Sieg) und Highscore-Eingabe. Alle UI-Texte auf Deutsch.

import { GameLoop } from "./shared/game-loop.js";
import { Input } from "./shared/input.js";
import { sound } from "./shared/sound.js";
import { getScores, qualifies, addScore } from "./shared/highscore.js";

import { createGemfall, GEMFALL_INFO } from "./games/gemfall/game.js";
import { createSidebreak, SIDEBREAK_INFO } from "./games/sidebreak/engine.js";
import { createPixelRunner, PIXELRUNNER_INFO } from "./games/pixelrunner/engine.js";

// Nur Gemfall ist derzeit aktiv – die anderen Spiele bleiben vorerst offline.
const ACTIVE_GAME_IDS = ["gemfall"];

const GAMES = [
  { id: "gemfall", info: GEMFALL_INFO, create: createGemfall },
  { id: "sidebreak", info: SIDEBREAK_INFO, create: createSidebreak },
  { id: "pixelrunner", info: PIXELRUNNER_INFO, create: createPixelRunner },
].filter((g) => ACTIVE_GAME_IDS.includes(g.id));

const input = new Input();

const els = {
  menuView: document.getElementById("menu-view"),
  gameView: document.getElementById("game-view"),
  cards: document.getElementById("game-cards"),
  canvas: document.getElementById("game-canvas"),
  gameTitle: document.getElementById("game-title"),
  hudScore: document.getElementById("hud-score"),
  hudLevel: document.getElementById("hud-level"),
  hudLives: document.getElementById("hud-lives"),
  hudExtraWrap: document.getElementById("hud-extra-wrap"),
  hudExtra: document.getElementById("hud-extra"),
  gameHint: document.getElementById("game-hint"),
  touchControls: document.getElementById("touch-controls"),
  backBtn: document.getElementById("back-btn"),
  pauseBtn: document.getElementById("pause-btn"),
  muteBtn: document.getElementById("mute-btn"),
  overlayInstructions: document.getElementById("overlay-instructions"),
  instructionsTitle: document.getElementById("instructions-title"),
  instructionsBody: document.getElementById("instructions-body"),
  instructionsStart: document.getElementById("instructions-start"),
  instructionsCancel: document.getElementById("instructions-cancel"),
  overlayEnd: document.getElementById("overlay-end"),
  endTitle: document.getElementById("end-title"),
  endDetail: document.getElementById("end-detail"),
  highscoreEntry: document.getElementById("highscore-entry"),
  highscoreName: document.getElementById("highscore-name"),
  highscoreSave: document.getElementById("highscore-save"),
  endRetry: document.getElementById("end-retry"),
  endMenu: document.getElementById("end-menu"),
  overlayPause: document.getElementById("overlay-pause"),
  pauseResume: document.getElementById("pause-resume"),
  pauseQuit: document.getElementById("pause-quit"),
};

let currentGame = null;   // aktive Spielinstanz
let currentGameId = null;
let pendingStart = null;  // Spiel, das nach der Anleitung gestartet wird
let loop = null;

// ---------- Menü aufbauen ----------

function formatHighscoreLine(gameId) {
  const scores = getScores(gameId);
  if (scores.length === 0) return "Highscore: noch keiner – sei der Erste!";
  const top = scores[0];
  return `Top-Highscore: ${top.score} (${top.name})`;
}

function buildMenu() {
  els.cards.innerHTML = "";
  GAMES.forEach((game) => {
    const card = document.createElement("article");
    card.className = "game-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${game.info.title} spielen`);

    const preview = document.createElement("canvas");
    preview.width = 480;
    preview.height = 270;
    game.info.drawPreview(preview);

    const title = document.createElement("h2");
    title.textContent = game.info.title;

    const desc = document.createElement("p");
    desc.className = "card-desc";
    desc.textContent = game.info.description;

    const controls = document.createElement("p");
    controls.className = "card-controls";
    controls.innerHTML = game.info.controls
      .map((c) => `<kbd>${c}</kbd>`)
      .join(" &nbsp; ");

    const hs = document.createElement("p");
    hs.className = "card-highscore";
    hs.textContent = formatHighscoreLine(game.id);

    card.append(preview, title, desc, controls, hs);
    card.addEventListener("click", () => { sound.init(); sound.play("click"); showInstructions(game); });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sound.init(); showInstructions(game); }
    });
    els.cards.appendChild(card);
  });
}

// ---------- Navigation ----------

function showMenu() {
  stopCurrentGame();
  els.gameView.classList.add("hidden");
  els.menuView.classList.remove("hidden");
  hideOverlay(els.overlayEnd);
  hideOverlay(els.overlayPause);
  buildMenu();
}

function showInstructions(game) {
  pendingStart = game;
  els.instructionsTitle.textContent = game.info.title;
  els.instructionsBody.innerHTML = game.info.instructions;
  showOverlay(els.overlayInstructions);
  els.instructionsStart.focus();
}

function startGame(game) {
  stopCurrentGame();
  currentGameId = game.id;
  els.menuView.classList.add("hidden");
  els.gameView.classList.remove("hidden");
  els.gameTitle.textContent = game.info.title;
  els.gameHint.textContent = game.info.hint;
  els.hudExtraWrap.style.display = game.info.hudExtraLabel ? "" : "none";
  els.canvas.width = game.info.canvasWidth;
  els.canvas.height = game.info.canvasHeight;

  const services = {
    input,
    sound,
    setHud: ({ score, level, lives, extra }) => {
      els.hudScore.textContent = score;
      els.hudLevel.textContent = level;
      els.hudLives.textContent = lives;
      if (game.info.hudExtraLabel) {
        els.hudExtraWrap.firstChild.textContent = game.info.hudExtraLabel + ": ";
        els.hudExtra.textContent = extra;
      }
    },
    onGameEnd: (result) => handleGameEnd(game, result),
  };

  const ctx2d = els.canvas.getContext("2d");
  ctx2d.imageSmoothingEnabled = false;
  currentGame = game.create(els.canvas, ctx2d, services);

  loop = new GameLoop(
    (dt) => { currentGame.update(dt); input.endFrame(); },
    () => currentGame.render()
  );
  currentGame.start();
  loop.start();
}

input.onPress((action) => {
  if (action === "pause" && currentGame) togglePause();
});

function stopCurrentGame() {
  if (loop) { loop.stop(); loop = null; }
  if (currentGame) { currentGame.stop(); currentGame = null; }
  currentGameId = null;
}

// ---------- Pause ----------

function togglePause() {
  if (!loop || !currentGame || loop.paused === undefined) return;
  if (!els.overlayEnd.classList.contains("hidden")) return;
  const paused = loop.togglePause();
  els.overlayPause.classList.toggle("hidden", !paused);
}

// ---------- Game Over / Sieg ----------

let lastResult = null;

function handleGameEnd(game, result) {
  if (loop) loop.stop();
  lastResult = { game, result };
  const win = result.win;
  els.endTitle.textContent = win ? "🏆 GEWONNEN!" : "💀 GAME OVER";
  els.endDetail.textContent = win
    ? `Stark! Endpunktestand: ${result.score}`
    : `Punktestand: ${result.score} – ${result.reason || ""}`;
  sound.play(win ? "win" : "lose");

  const isRecord = qualifies(game.id, result.score);
  els.highscoreEntry.classList.toggle("hidden", !isRecord);
  els.highscoreName.value = "";
  if (isRecord) setTimeout(() => els.highscoreName.focus(), 50);

  showOverlay(els.overlayEnd);
  els.endRetry.focus();
}

function saveHighscoreIfPending() {
  if (!lastResult) return;
  const { game, result } = lastResult;
  if (qualifies(game.id, result.score)) {
    addScore(game.id, els.highscoreName.value, result.score);
  }
}

// ---------- Overlays ----------

function showOverlay(el) { el.classList.remove("hidden"); }
function hideOverlay(el) { el.classList.add("hidden"); }

// ---------- Event-Wiring ----------

els.backBtn.addEventListener("click", () => { sound.play("click"); showMenu(); });
els.pauseBtn.addEventListener("click", () => togglePause());
els.pauseResume.addEventListener("click", () => togglePause());
els.pauseQuit.addEventListener("click", () => { hideOverlay(els.overlayPause); showMenu(); });
els.endMenu.addEventListener("click", () => { saveHighscoreIfPending(); showMenu(); });
els.endRetry.addEventListener("click", () => {
  saveHighscoreIfPending();
  hideOverlay(els.overlayEnd);
  if (lastResult) startGame(lastResult.game);
});
els.instructionsStart.addEventListener("click", () => {
  hideOverlay(els.overlayInstructions);
  if (pendingStart) { const g = pendingStart; pendingStart = null; startGame(g); }
});
els.instructionsCancel.addEventListener("click", () => { hideOverlay(els.overlayInstructions); pendingStart = null; });
els.highscoreSave.addEventListener("click", () => {
  saveHighscoreIfPending();
  els.highscoreEntry.classList.add("hidden");
});
els.highscoreName.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); saveHighscoreIfPending(); els.highscoreEntry.classList.add("hidden"); }
  e.stopPropagation();
});

els.muteBtn.addEventListener("click", () => {
  sound.init();
  const muted = sound.toggleMuted();
  els.muteBtn.textContent = muted ? "🔇 Stumm" : "🔊 Sound";
});
els.muteBtn.textContent = sound.isMuted() ? "🔇 Stumm" : "🔊 Sound";

input.attachTouchControls(els.touchControls);
window.addEventListener("pointerdown", () => sound.init(), { once: true });

buildMenu();
