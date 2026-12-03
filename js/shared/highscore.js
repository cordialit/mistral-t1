// Highscores: Top 5 pro Spiel, persistent in localStorage.

const STORAGE_KEY = "retro-games-highscores-v1";
const MAX_ENTRIES = 5;

function loadAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    return typeof data === "object" && data !== null ? data : {};
  } catch {
    return {};
  }
}

function saveAll(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Speicher voll oder nicht verfügbar – Highscores sind dann flüchtig
  }
}

/** Liefert die Highscore-Liste eines Spiels (absteigend sortiert). */
export function getScores(gameId) {
  const all = loadAll();
  return Array.isArray(all[gameId]) ? all[gameId] : [];
}

/** Prüft, ob ein Punktestand für einen Top-5-Platz reicht. */
export function qualifies(gameId, score) {
  if (score <= 0) return false;
  const scores = getScores(gameId);
  return scores.length < MAX_ENTRIES || score > scores[scores.length - 1].score;
}

/**
 * Trägt einen neuen Highscore ein.
 * @returns {number|null} Rang (1-basiert) oder null, wenn der Platz nicht gereicht hat.
 */
export function addScore(gameId, name, score) {
  const all = loadAll();
  const list = Array.isArray(all[gameId]) ? all[gameId] : [];
  const entry = { name: String(name || "???").slice(0, 12).toUpperCase(), score };
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const rank = list.indexOf(entry) + 1;
  all[gameId] = list.slice(0, MAX_ENTRIES);
  saveAll(all);
  return rank <= MAX_ENTRIES ? rank : null;
}
