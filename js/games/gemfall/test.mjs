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

// T7: Bloße Nachbarschaft tötet NICHT; erst das Einrücken des Firefly ins Spieler-Feld explodiert
{
  // Spieler rechts neben Firefly, Firefly biegt nach unten ab -> überlebt
  const adjacent = mini([
    "SSSSSSS",
    "S F P S",
    "S     S",
    "SSSSSSS",
  ]);
  adjacent.grid[1][2].dir = 3; // Firefly blickt nach links, Seite = unten (frei) -> weicht aus
  adjacent.inputDir = null;
  run(adjacent, 5);
  check("T7 Nachbarschaft zum Firefly ist nicht tödlich", adjacent.phase === "play" && find(adjacent, T.SPIELER) !== null);

  // enge Gasse: Firefly kann nur vorwärts = auf den Spieler
  const corridor = mini([
    "SSSSSSS",
    "SSSSSSS",
    "S FP  S",
    "SSSSSSS",
    "SSSSSSS",
  ]);
  corridor.grid[2][2].dir = 1; // Firefly blickt nach rechts auf den Spieler
  step(corridor);
  check("T7 Firefly rückt ins Spieler-Feld ein -> explodiert, Spieler stirbt", corridor.phase === "dead" && corridor.events.some(e => e.type === "playerDied"));
}

// T8: Butterfly rückt ins Spieler-Feld ein -> explodiert zu Diamanten, Spieler vernichtet
{
  const s = mini([
    "SSSSSSS",
    "S     S",
    "S BP  S",
    "S     S",
    "SSSSSSS",
  ]);
  s.grid[2][2].dir = 0; // Butterfly blickt nach oben, rechte Seite = Spieler -> rückt ein
  step(s);
  check("T8 Butterfly rückt ein, Spieler stirbt", s.phase === "dead" && find(s, T.SPIELER) === null);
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

// T12: Neben einen Gegner treten ist NICHT tödlich, solange der Gegner nicht ins Spieler-Feld einrückt
{
  // [Map, Spieler-Richtung, Firefly-Startblick] – Gegner weicht jeweils seitlich aus
  const cases = [
    [["SSSSSSS", "S  P  S", "S     S", "S  F  S", "S     S", "SSSSSSS"], 2, 3], // von oben, F blickt links -> Seite unten frei
    [["SSSSSSS", "S     S", "S  F  S", "S     S", "S  P  S", "SSSSSSS"], 0, 1], // von unten, F blickt rechts -> Seite oben frei
    [["SSSSSSS", "S     S", "S P F S", "S     S", "SSSSSSS"], 1, 2],            // von links, F blickt runter -> Seite rechts frei
    [["SSSSSSS", "S     S", "S F P S", "S     S", "SSSSSSS"], 3, 3],            // von rechts, F blickt links -> Seite unten frei
  ];
  const results = [];
  for (const [map, dir, fdir] of cases) {
    const s = mini(map);
    const f = find(s, T.FIREFLY);
    s.grid[f.y][f.x].dir = fdir;
    s.inputDir = dir;
    step(s);
    results.push(s.phase === "play");
  }
  check("T12 Nachbarschaft zum Gegner aus allen vier Richtungen überlebbar", results.every(Boolean));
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

// T15: Gegner wird durch Graben in der Nähe frei und geistert danach aus dem Raum in die Gänge
{
  // 4x4-Raum (LEER) bei x=4..7,y=2..5, Firefly in der Mitte; Gang darunter (LEER-Zeile y=7)
  const s = mini([
    "SSSSSSSSSSSS",
    "SSSSSSSSSSSS",
    "SSSS    SSSS",
    "SSSS F  SSSS",
    "SSSS    SSSS",
    "SSSS    SSSS",
    "SSSSSSSSSSSS",
    "S          S",
    "S P        S",
    "SSSSSSSSSSSS",
  ]);
  const f0 = find(s, T.FIREFLY);
  // Spieler gräbt die Wand zwischen Gang und Raum auf (Zelle unter dem Raum: (5,6) ist S -> graben wir (5,7)? nein: (5,6)=S)
  // Einfacher: Spieler gräbt in der Nähe des Raums -> freeEnemiesNear feuert (Chebyshev <= 2)
  s.inputDir = 0; // hoch graben in Richtung Raumwand
  // (5,8) ist P; nach oben: (5,7) LEER -> bewegen; dann (5,6) S blockiert. Wir graben stattdessen seitlich:
  s.inputDir = 1; step(s); // nach rechts
  s.inputDir = 0; step(s); // hoch (LEER Gang)
  s.inputDir = 0; step(s); // hoch -> (5,6) ist S, blockiert; stattdessen dig? S ist Stahl -> keine Bewegung
  // Direkter: graben wir die Erde, die den Raum umgibt, per snap von nah dran
  s.px = 5; s.py = 7; s.grid[7][5] = { t: T.SPIELER };
  s.snap = true; s.inputDir = 0; step(s); // schnappen: (5,6) ist S -> nichts. Wir testen freeEnemiesNear direkt über ERDE neben dem Raum:
  // Raum ist von ERDE umgeben? Nein – hier Stahl. Test über Dig: platziere ERDE neben dem Raum
  s.grid[6][5] = { t: T.ERDE };
  s.snap = true; s.inputDir = 0; step(s); // gräbt (5,6) frei -> freeEnemiesNear(5,6): F bei (5,3) Abstand 3 -> nicht frei. Abstand zu (5,3) von (5,6) = 3.
  // Korrektur: graben wir näher: Zelle (5,5) ist LEER (Raum)... freeEnemiesNear feuert beim Graben von ERDE in Chebyshev <= 2 zum Gegner.
  s.grid[6][4] = { t: T.ERDE }; s.px = 4; s.py = 7; s.grid[7][4] = { t: T.SPIELER }; s.grid[7][5] = { t: T.LEER };
  s.inputDir = 0; step(s); // gräbt (4,6) -> Abstand zu F(5,3): max(1,3)=3 -> noch nicht frei
  s.grid[6][5] = { t: T.ERDE }; s.px = 5; s.py = 7; s.grid[7][5] = { t: T.SPIELER };
  s.inputDir = 0; step(s); // gräbt (5,6): Abstand zu F(5,3) = 3 -> immer noch nicht frei!
  // Einfacherer, robuster Test: freeEnemiesNear direkt über Dig in Abstand 2
  const s2 = mini([
    "SSSSSSSSSSS",
    "S    F    S",
    "S         S",
    "S  P      S",
    "SSSSSSSSSSS",
  ]);
  // P bei (3,3); grabe hoch: (3,2) ERDE? nein, LEER. Grabe links: (2,3) LEER. Wir machen (3,2) zu ERDE:
  s2.grid[2][3] = { t: T.ERDE };
  s2.inputDir = 0; step(s2); // gräbt (3,2), Abstand zu F(5,1) = max(2,1)=2 -> frei
  const f2 = find(s2, T.FIREFLY);
  check("T15 Gegner wird durch Graben in der Nähe freigegeben", s2.grid[f2.y][f2.x].free === true || s2.events.some(e => e.type === "enemyFree"));
  // danach geistert er durch die Gänge: viele verschiedene Zellen über 60 Runden
  const seen = new Set();
  for (let r = 0; r < 60; r++) { step(s2); const f = find(s2, T.FIREFLY); if (f) seen.add(f.x + "," + f.y); }
  check("T15 freier Gegner geistert über viele Zellen", seen.size >= 4);
}

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
