# Retro Games

Eine kleine, statische Website mit drei selbstgebauten Retro-Games im Stil von C64-Klassikern.
**Kein Build-Step, keine Frameworks, kein Backend** – reines HTML5, CSS3 und Vanilla JavaScript (ES-Module).
Ausgeliefert über **GitHub Pages**.

## Die drei Spiele

| Spiel | Genre | Inhalt |
|---|---|---|
| **Gemfall** | Boulder-Dash-Klon (eigenständig) | 8 handgebaute Level, Felsphysik, Fireflies & Butterflies, Schnappen, Timer, 3 Leben |
| **SideBreak** | Krakout-Klon | Schläger seitlich, Ball horizontal; 5 Level, Power-Ups (Laser, Multiball, …), 3 Leben |
| **Pixel Runner** | Jump'n'Run | Sidescroller mit scrollender Kamera, Stomp-Gegner, Münzen, Stacheln, bewegliche Plattformen; 3 Level |

## Steuerung

| Aktion | Tasten |
|---|---|
| Bewegen / Graben / Laufen | Pfeiltasten oder `WASD` |
| Springen / Ball starten / Laser | `Leertaste` |
| Gemfall: Schnappen (Feld freigraben, ohne sich zu bewegen) | `Leertaste` + Richtung |
| Pause | `Esc` oder `P` |
| Mobile | On-Screen-Buttons (werden auf Touch-Geräten eingeblendet) |

## Features

- **Highscores:** Top 5 pro Spiel in `localStorage`, Anzeige auf den Spielkarten, Namenseingabe bei neuem Rekord
- **Sound:** komplett per Web Audio API generiert (Square-/Triangle-/Noise-Wellen), keine Audiodateien; Mute-Schalter (Einstellung wird gemerkt)
- **Pause** mit `Esc`/`P`, Spielanleitung als Overlay vor jedem Start
- **Responsive** für Desktop und Mobile; alle Grafiken per Canvas 2D mit Pixel-Look (`imageSmoothingEnabled = false`)

## Projektstruktur

```text
/
├── index.html            (Hauptmenü + Spielansicht)
├── css/style.css
├── js/
│   ├── main.js           (Menü, Navigation, Overlays)
│   ├── shared/
│   │   ├── game-loop.js  (requestAnimationFrame, Delta-Time)
│   │   ├── highscore.js  (localStorage, Top 5 pro Spiel)
│   │   ├── sound.js      (Web Audio API, generierte Chiptune-Effekte)
│   │   └── input.js      (Tastatur + Touch)
│   └── games/
│       ├── gemfall/      (engine.js = reiner rundenbasierter Sim-Kern, game.js, renderer.js, levels.js, test.mjs)
│       ├── sidebreak/    (engine.js, levels.js – 5 Brick-Layouts)
│       └── pixelrunner/  (engine.js, levels.js – 3 ASCII-Levels)
└── README.md
```

## Lokal starten

Da alles statisch ist, genügt ein beliebiger statischer Server, z. B.:

```bash
python3 -m http.server 8000
```

Dann im Browser `http://localhost:8000` öffnen. (ES-Module brauchen HTTP – ein direkter Doppelklick auf `index.html` funktioniert wegen der Modul-Laderichtlinien nicht in allen Browsern.)

## GitHub Pages aktivieren

1. Repo auf GitHub pushen (Branch `main`).
2. Im Repo: **Settings → Pages → Build and deployment → Source: „Deploy from a branch“**.
3. Branch **`main`**, Ordner **`/` (root)** wählen und speichern.
4. Nach wenigen Minuten ist die Seite unter `https://<benutzername>.github.io/<repo-name>/` erreichbar.

## Neue Level hinzufügen

- **Gemfall:** Eintrag in `js/games/gemfall/levels.js` kopieren – Legende steht im Dateikopf (ASCII, 40×22).
- **SideBreak:** Eintrag in `js/games/sidebreak/levels.js` – ein Zeichen pro Ziegel (`1`–`3` Trefferpunkte, `.` leer).
- **Pixel Runner:** Eintrag in `js/games/pixelrunner/levels.js` – Legende im Dateikopf (ASCII, 15 Zeilen).
