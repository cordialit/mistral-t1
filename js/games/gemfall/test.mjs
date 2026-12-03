// Automatisierte Tests für den reinen Gemfall-Simulationskern.
// Ausführen: node js/games/gemfall/test.mjs
import { createState, step, T, ROCK_FALLEND, ROCK_STEHEND } from "./engine.js";

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name}`); }
}

function mini(map, meta = {}, seed = 42) {
  return createState({ map, zeit: 999, benoetigt: 1, wert: 10, bonuswert: 15, ...meta }, { seed });
}
function find(state, t) {
  for (let y = 0; y < state.rows; y++)
    for (let x = 0; x < state.cols; x++)
      if (state.grid[y][x].t === t) return { x, y };
  return null;
}
function count(state, t) {
  let n = 0;
  for (let y = 0; y < state.rows; y++)
    for (let x = 0; x < state.cols; x++)
      if (state.grid[y][x].t === t) n++;
  return n;
}
function run(state, rounds) { for (let i = 0; i < rounds; i++) step(state); }

// T1: Ungestützter Felsen fällt exakt 1 Zelle pro Runde
{
  const s = mini([
    "SSSSSS",
    "S O  S",
    "S    S",
    "S    S",
    "S    S",
    "SSSSSS",
  ]);
  run(s, 1);
  const p1 = find(s, T.FELSEN);
  run(s, 2);
  const p3 = find(s, T.FELSEN);
  run(s, 10);
  const pEnd = find(s, T.FELSEN);
  check("T1 fällt 1 Zelle/Runde (nach 3 Runden 3 Zellen)", p1.y === 2 && p3.y === 4);
  check("T1 fällt nicht mehr als 1 Zelle/Runde (Boden bleibt)", pEnd.y === 4 && s.grid[4][2].rock === ROCK_STEHEND);
}

// T2: Felsen auf Ziegelwand rollt bei freier linker Flanke nach links und fällt dann weiter; blockiert = bleibt
{
  const s = mini([
    "SSSSSSS",
    "S      S",
    "S  O   S",  // Felsen (3,2)
    "S  #   S",  // Ziegel (3,3) – runde Auflage
    "S      S",
    "SSSSSSS",
  ]);
  step(s);
  const r1 = find(s, T.FELSEN);
  check("T2 rollt diagonal nach links (2,3), Zustand FALLEND", r1.x === 2 && r1.y === 3 && s.grid[3][2].rock === ROCK_FALLEND);
  step(s);
  const r2 = find(s, T.FELSEN);
  check("T2 fällt nach dem Rollen weiter nach (2,4)", r2.x === 2 && r2.y === 4);

  const s3 = mini([
    "SSSSSSS",
    "S      S",
    "S  O   S",  // Felsen (3,2)
    "S#####S",   // alle Flanken und die Auflage blockiert
    "SSSSSSS",
  ]);
  step(s3);
  const rb = find(s3, T.FELSEN);
  check("T2 blockierte Flanken: Felsen bleibt stehen", rb.x === 3 && rb.y === 2 && s3.grid[2][3].rock === ROCK_STEHEND);
}

// T3: Felsen auf STAHL bleibt (kein Abrollen), auf ERDE ebenfalls
{
  const sS = mini([
    "SSSSSSS",
    "S      S",
    "S  O   S",
    "S  S   S",
    "SSSSSSS",
  ]);
  run(sS, 3);
  const rs = find(sS, T.FELSEN);
  check("T3 Felsen auf Stahlwand bleibt stehen (kein Roll)", rs.x === 3 && rs.y === 2 && sS.grid[2][3].rock === ROCK_STEHEND);

  const sE = mini([
    "SSSSSSS",
    "S      S",
    "S  O   S",
    "S  .   S",
    "SSSSSSS",
  ]);
  run(sE, 3);
  const re = find(sE, T.FELSEN);
  check("T3 Felsen auf Erde bleibt stehen", re.x === 3 && re.y === 2);
}

// T4: Fallender Felsen auf Butterfly -> nach den Explosionsphasen 9 Diamanten im 3x3, Stahl unverändert
{
  const s = mini([
    "SSSSSSS",
    "S     S",
    "S  O  S",  // Felsen (3,2), wird fallend gesetzt
    "S  B  S",  // Butterfly (3,3)
    "S     S",
    "S     S",
    "SSSSSSS",
  ]);
  s.grid[2][3].rock = ROCK_FALLEND;
  step(s);  // Aufprall -> Explosion
  run(s, 6); // Stufen 0-4 durchlaufen lassen
  check("T4 9 Diamanten im 3x3-Feld", count(s, T.DIAMANT) === 9);
  check("T4 Stahlwand unverändert (24 Zellen)", count(s, T.STAHL) === 24);
  check("T4 Butterfly vernichtet, keine Kettenexplosion", count(s, T.BUTTERFLY) === 0 && count(s, T.EXPLOSION) === 0);
}

// T5: Fallender Felsen auf Spieler -> Spieler nicht mehr im Grid, Explosion endet als LEER
{
  const s = mini([
    "SSSSSSS",
    "S     S",
    "S  O  S",
    "S  P  S",
    "S     S",
    "SSSSSSS",
  ]);
  s.grid[2][3].rock = ROCK_FALLEND;
  step(s);
  check("T5 Spieler nach Aufprall nicht mehr im Grid", find(s, T.SPIELER) === null && s.phase === "dead" && s.events.some(e => e.type === "playerDied"));
  run(s, 6);
  check("T5 Explosionsfeld endet als LEER (kein Diamant)", count(s, T.EXPLOSION) === 0 && count(s, T.DIAMANT) === 0 && count(s, T.LEER) === 20);
}

// T6: Firefly läuft im leeren 4x4-Raum das 2x2-Karussell (nach 8 Runden wieder auf Start)
{
  const s = mini([
    "SSSSSS",
    "S    S",
    "S F  S",
    "S    S",
    "S    S",
    "SSSSSS",
  ]);
  const start = find(s, T.FIREFLY);
  run(s, 8);
  const end = find(s, T.FIREFLY);
  check("T6 Firefly nach 8 Runden wieder auf Startzelle", end.x === start.x && end.y === start.y);
}

// T7: Firefly mit Spieler in Nachbarzelle explodiert in derselben Runde, ohne sich zu bewegen
{
  const s = mini([
    "SSSSSS",
    "S F  S",
    "S P  S",
    "S    S",
    "SSSSSS",
  ]);
  step(s);
  check("T7 Firefly explodiert sofort bei Spieler-Nachbar", s.phase === "dead" && s.events.some(e => e.type === "playerDied"));
  check("T7 Firefly hat sich nicht bewegt (alte Zelle = Explosion)", s.grid[1][2].t === T.EXPLOSION);
}

// T8: Butterfly mit Spieler in Nachbarzelle explodiert sofort -> Diamanten, Spieler vernichtet
{
  const s = mini([
    "SSSSSSS",
    "S     S",
    "S B   S",
    "S P   S",
    "S     S",
    "SSSSSSS",
  ]);
  step(s);
  check("T8 Butterfly explodiert sofort, Spieler stirbt", s.phase === "dead" && find(s, T.SPIELER) === null);
  run(s, 6);
  check("T8 Explosion endet als 9 Diamanten", count(s, T.DIAMANT) === 9);
}

// T9: Schieben – 1/8-Chance pro Runde; 20 Push-Versuche, im Schnitt nahe 8 Runden
{
  const map = [
    "SSSSSSSSSSSS",
    "S          S",
    "S P O      S",  // Spieler (2,2), Felsen (4,2)
    "SSSSSSSSSSSS",
  ];
  const roundsPerPush = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    const s = mini(map, { benoetigt: 99 }, 1000 + attempt); // pro Versuch anderer Seed
    let rounds = 0;
    while (find(s, T.FELSEN).x === 4 && rounds < 200) {
      s.inputDir = 1; // rechts
      step(s);
      rounds++;
    }
    roundsPerPush.push(rounds);
  }
  const mean = roundsPerPush.reduce((a, b) => a + b, 0) / roundsPerPush.length;
  check("T9 Felsen lässt sich schieben (alle 20 Versuche erfolgreich)", roundsPerPush.every(r => r < 200));
  check(`T9 mittlere Runden pro Schieben nahe 8 (ist ${mean.toFixed(1)})`, mean > 4 && mean < 16);
}

// T10: Erreichen der benötigten Diamanten öffnet den Ausgang
{
  const s = mini([
    "SSSSSSSS",
    "SP**  XS",
    "SSSSSSSS",
  ], { benoetigt: 2 });
  s.inputDir = 1;
  step(s);
  step(s);
  check("T10 Ausgang öffnet sich bei Erreichen der Quote", s.exitOpen === true && s.collected === 2);
}

// T11: Schnappen gräbt Erde frei bzw. nimmt einen Diamanten, ohne dass der Spieler sich bewegt
{
  const s = mini([
    "SSSSSS",
    "S.P* S",
    "SSSSSS",
  ]);
  s.snap = true;
  s.inputDir = 3; step(s);
  check("T11 Schnappen: Erde links geräumt, Spieler bleibt", s.grid[1][1].t === T.LEER && s.px === 2);
  s.inputDir = 1; step(s);
  check("T11 Schnappen: Diamant rechts eingesammelt, Spieler bleibt", s.collected === 1 && s.grid[1][3].t === T.LEER && s.px === 2);
}

// T12: Neben einen Gegner treten ist tödlich – egal aus welcher Richtung (keine Scan-Reihenfolge-Effekte)
{
  const results = [];
  for (const [map, dir] of [
    [["SSSSSSS", "S..P..S", "S.....S", "S..F..S", "S.....S", "SSSSSSS"], 2],  // von oben
    [["SSSSSSS", "S.....S", "S..F..S", "S.....S", "S..P..S", "SSSSSSS"], 0],  // von unten
    [["SSSSSSS", "S.....S", "SP.F..S", "S.....S", "SSSSSSS"], 1],            // von links
    [["SSSSSSS", "S.....S", "S.F.P.S", "S.....S", "SSSSSSS"], 3],            // von rechts
  ]) {
    const s = mini(map);
    s.inputDir = dir;
    step(s);
    results.push(s.phase === "dead");
  }
  check("T12 Kontakt tötet aus allen vier Richtungen gleich", results.every(Boolean));
}

// T13: Befreien per Schnappen aus Abstand 2, dann weglaufen – überlebt aus allen vier Richtungen;
// der Gegner geistert danach frei herum
{
  const cases = [
    [["SSSSSSSSS", "S       S", "S  ...  S", "S  .F.  S", "S  ...  S", "S       S", "S       S", "SSSSSSSSS"], { snap: 2, away: [3, 3, 3] }],
    [["SSSSSSSSS", "S       S", "S       S", "S  ...  S", "S  .F.  S", "S  ...  S", "S       S", "SSSSSSSSS"], { snap: 0, away: [2, 3, 3] }],
    [["SSSSSSSSS", "S       S", "S ...   S", "S .F.   S", "S ...   S", "S       S", "SSSSSSSSS"], { snap: 1, away: [2, 2] }],
    [["SSSSSSSSS", "S       S", "S   ... S", "S   .F. S", "S   ... S", "S       S", "SSSSSSSSS"], { snap: 3, away: [1, 2, 2] }],
  ];
  const placements = [[4, 1], [4, 6], [1, 3], [7, 3]];
  const results = [];
  cases.forEach(([map, plan], i) => {
    const s = mini(map);
    const [px, py] = placements[i];
    s.grid[py][px] = { t: T.SPIELER }; s.px = px; s.py = py;
    const fStart = find(s, T.FIREFLY);
    s.snap = true; s.inputDir = plan.snap; step(s);   // Käfigwand freischnappen
    s.snap = false;
    let alive = s.phase === "play";
    for (const d of plan.away) { s.inputDir = d; step(s); alive = alive && s.phase === "play"; }
    s.inputDir = null;
    const f = find(s, T.FIREFLY);
    results.push({ alive, escaped: f !== null && (f.x !== fStart.x || f.y !== fStart.y) });
  });
  check("T13 Befreien per Schnappen überlebt aus allen vier Richtungen", results.every(r => r.alive));
  check("T13 befreiter Gegner verlässt den Käfig", results.some(r => r.escaped));
}

// T14: Gegner rückt nicht in derselben Runde in die vom Spieler verlassene Zelle nach
{
  const s = mini([
    "SSSSSSS",
    "S     S",
    "S F P S",
    "S     S",
    "SSSSSSS",
  ]);
  s.grid[2][2].dir = 1; // Firefly blickt nach rechts, Richtung Spieler
  s.inputDir = 1; step(s);
  check("T14 Spieler entkommt einem nachrückenden Gegner", s.phase === "play");
}

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
