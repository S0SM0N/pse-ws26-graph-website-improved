# ICEBERG (improved)

**I**nteractive **C**lient-Side **E**nvironment for **B**uilding and **E**xploring **R**andom **G**raphs

Eine überarbeitete Version von `pse-ws26-graph-website`. Zufallsgraphen (RGG, GIRG, HRG) werden komplett im
Browser erzeugt, in 2D/3D dargestellt, analysiert, in Datensätzen verglichen und exportiert.

## Schnellstart

```bash
npm install
npm run dev        # Entwicklungsserver
npm test           # Unit-Tests (vitest)
npm run check      # Typecheck (svelte-check + tsc)
npm run build      # Produktions-Build nach dist/
```

Die WebAssembly-Module (`src/lib/wasm/girgs.*`, `src/lib/wasm/wembed.*`) liegen vorkompiliert bei.
Neu bauen (benötigt Emscripten, z. B. über Docker):

```bash
docker build -t iceberg-wasm .
docker run --rm -v "$PWD":/app iceberg-wasm
```

## Was gegenüber dem Original verbessert wurde

### Fehler behoben
| Original | Jetzt |
|---|---|
| „Random“-Checkboxen der Seeds wurden ignoriert | Zufällige Seeds werden pro Graph neu gezogen und **gespeichert** → jeder Graph ist reproduzierbar („Use current graph“) |
| Kantenanzahl in der Tabelle = `edges.length` (doppelt so groß), Durchschnittsgrad dadurch 4m/n | `m = edges.length / 2`, Durchschnittsgrad `2m/n` |
| Dichte `m / (n(n+1)/2)` | `2m / (n(n−1))` |
| Durchmesser mit TK-FUB auf **unzusammenhängenden** Graphen (falsche Werte) | Exakter Durchmesser der größten Zusammenhangskomponente |
| `clipToBox`: Klammerfehler `(0 - inside.x / dx)` → falsch geclippte Torus-Kanten | Neu implementiert und getestet (`render/geometry.ts`) |
| RGG: O(n²), jede Kante doppelt, Seed ohne Wirkung, `console.log` pro Knoten/Kante | Grid-basiert O(n + m), jede Kante einmal, seedbarer PRNG, Torus optional, 1–3 Dimensionen |
| HRG wurde neben den sichtbaren Bereich gezeichnet (Kamera fest auf (50, 50)) | Automatisches Einpassen jeder Zeichnung, HRG im Einheitskreis (native Darstellung) |
| `console.log` ganzer Arrays (sehr langsam bei 10⁵ Knoten) | entfernt |
| GIRG-Seite stürzte ab, wenn ein gespeicherter Graph vor dem ersten Generieren gewählt wurde | Daten werden sauber pro Graph geladen |
| „Download selected“, „Show Full Screen“, „Download Zip“ (Import) ohne Funktion | Export-Menü (aktueller / ausgewählte / ganzer Datensatz), Vollbild, PNG-Screenshot |
| Datensätze nur in `sessionStorage` (Metadaten), Graphen in IndexedDB ohne Aufräumen | Alles in IndexedDB, übersteht Reloads, Löschen entfernt auch die Daten |
| Import: 1-basierte IDs per Heuristik, Duplikate/Self-Loops blieben | Beliebige Knoten-IDs (auch Strings), Duplikate & Self-Loops werden entfernt, SNAP/KONECT/MatrixMarket/CSV |
| Spalten-Statistiken (Min/Max/Mean) wurden nie berechnet | Fußzeile mit Min / Mittelwert / Std.-Abw. / Max |

### Neue Funktionen
- **Web Worker**: Generierung, Layout (WEmbed), Eigenschaften und Datei-Parsing laufen im Hintergrund – die UI friert nicht ein, Jobs sind abbrechbar.
- **Deklarative Generierung mit Parameter-Ranges**: Jeder Parameter ist entweder ein fester Wert oder eine Range
  (von, bis, Steps, Skala `lin` / `log` / `hyp` = gleichmäßig in 1/x); Bool-Parameter können „both“ sein.
  Der Datensatz enthält das kartesische Produkt aller Werte × Wiederholungen. **Generate** gleicht den Datensatz
  mit der Spezifikation ab: unveränderte Kombinationen bleiben, weggefallene werden gelöscht, nur neue werden
  berechnet (Vorschau „+neu / behalten / −entfernt“). **Resample all** zieht alle Zufalls-Seeds neu.
  Die angewandte Spezifikation wird pro Datensatz und Modell gespeichert und als JSON (Version 2) exportiert.
- **Eigenschaften**: Min/Max/Durchschnittsgrad, Dichte, Komponenten, größte Komponente, isolierte Knoten, Durchmesser, Dreiecke, globales & lokales Clustering, Gradverteilung.
- **Tabelle**: Spalten wählbar, sortierbar, eigene Formel-Spalten mit Live-Validierung (`log`, `ln`, `sqrt`, `abs`, `exp`, `pi`, `e`), CSV-Export.
- **Plots**: beliebige Eigenschaft gegen beliebige Eigenschaft (lin/log), Gradverteilung (PDF/CCDF, log-log); Klick auf Punkt wählt den Graphen.
- **Darstellung**: ein WebGL-Renderer, Rendern nur bei Bedarf, runde Knoten, Färbung nach Grad, Knotengröße/Kantentransparenz, Ground-Space (Torus-Box, Hyperbolische Scheibe), 1D-Torus als Kreis.
- **Formular**: Validierung pro Feld mit Meldung direkt am Feld, Werte bleiben pro Modell erhalten, Parameter-Export/Import als JSON (liest auch das alte Format).

## Struktur

```
src/
  App.svelte, app.css             Shell, Design-Tokens
  pages/        Home, Workspace
  components/   DatasetSidebar, GeneratorPanel, GraphView, GraphCanvas, TableView, PlotView, Toasts
  lib/
    models.ts            Parameter-Schemas aller Modelle (Formular, Validierung, Export)
    spec.ts              Ranges (lin/log/hyp), kartesisches Produkt, Kombinations-Schlüssel
    properties.ts        Tabellenspalten / Formelsymbole
    formula.ts           Parser + Auswertung für eigene Spalten
    generators/          rgg.ts (TS), wasm.ts (GIRG/HRG/WEmbed)
    analysis/            CSR, BFS, TK-FUB, Komponenten, Dreiecke, Statistiken
    io/                  Kantenlisten, Parameterdateien, Zip/Download
    render/geometry.ts   Puffer für three.js (Torus-Kanten, Farben)
    store/               Workspace-State (Svelte 5 Runes), IndexedDB, Spalten
    worker/              Worker + Promise-RPC
wasm/                    C++-Wrapper + girgs/wembed als vendored Quellcode
```

`wasm/girgs` (MIT, HPI) und `wasm/wembed` (MIT) sind als Quellcode eingebunden statt als Git-Submodule,
weil girgs für den Emscripten-Build gepatcht ist (OpenMP in `source/girgs|hypergirgs/CMakeLists.txt` deaktiviert).

## Autoren (Original)

Simon Kubacki, Finn Kaess, Helena Koenig, Vincent Mueller, Julian Holzmann, Felix Chabod
