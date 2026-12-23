# Schmerzverlauf – Kopfschmerz- und Migräne-Kalender

Eine schlanke, vollständig lokale Web-App zum Erfassen von Kopfschmerzattacken, zum
Erkennen von Mustern und zum Erstellen eines Arztberichts.

**Vollständig kostenlos, spendenbasiert.** Es gibt keinen Kauf, keine Paywall und
keinen Pro-Tier – alle Funktionen sind für alle Nutzer:innen frei. Wer die
Entwicklung unterstützen möchte, kann freiwillig über Ko-fi spenden.

**Privacy first:** Alle Einträge liegen ausschließlich im `localStorage` des Browsers.
Es gibt kein Nutzerkonto, keine Datenbank und keinen Server, der Gesundheitsdaten
speichert. Dadurch kostet der Betrieb praktisch nichts – die App ist eine rein
statische Single-Page-App.

## Features

- **Kalender** – Monatsansicht, farbcodiert nach Schmerzintensität, Mehrfacheinträge pro Tag
- **Schnell-Erfassung am Handy** – Schritt-für-Schritt-Flow, ein Minimal-Eintrag sind zwei
  Taps; Auswahllisten sortieren sich nach der eigenen Häufigkeit
- **Eintrags-Editor** – Datum, Beginn, Dauer, Intensität (1–10), Kopfschmerzart,
  Schmerzcharakter, Aura, Lokalisation, Begleitsymptome, Auslöser, Medikamente inkl.
  Dosis/Uhrzeit/Wirkung, Beeinträchtigung, Schlaf, Stress, Zyklus, Wetterwechsel, Notizen;
  eigene Auslöser, Symptome und Medikamente frei ergänzbar
- **Übersicht** – Kopfschmerztage, Attacken, Ø Intensität, Ø Dauer, Tage mit
  Akutmedikation, kopfschmerzfreie Serie, Verlaufskurve
- **Analyse über den gesamten Zeitraum** – automatisch erkannte Muster, Auslöser-Profil,
  Wochentag- und Tageszeit-Verteilung, Begleitsymptome, Medikamenten-Wirksamkeit,
  monatsgenauer Medikamenten-Report
- **Jahres-Heatmap**
- **Arztbericht** zum Drucken bzw. als PDF (A4-optimiert), inklusive Krankengeschichte
  und den Spalten des DMKG-Kopfschmerzkalenders
- **CSV-Export** für Excel und Praxissoftware
- **Warnung bei Medikamenten-Übergebrauch** nach den ICHD-3-Grenzwerten
- **Verschlüsseltes Backup** – eine Datei mit allen Einträgen, per Passwort mit
  AES-256-GCM verschlüsselt (PBKDF2, 310 000 Runden). Gedacht für den Gerätewechsel:
  ablegen wo man will, auf dem neuen Handy einspielen. Dazu weiterhin Klartext-JSON
  und die Migration alter Einträge
- **Backup-Erinnerung**, wenn längere Zeit nicht gesichert wurde
- **PWA** – installierbar, funktioniert offline
- Deutsch/Englisch, Hell/Dunkel, Tageserinnerung

Ein zurückhaltender **Ko-fi-Spendenlink** liegt in der Kopfzeile, als kleines Banner
auf der Übersicht und in den Einstellungen.

## Tech Stack

Vite · React 18 · TypeScript · Tailwind CSS · shadcn/ui (Radix) · Recharts · date-fns

## Lokale Entwicklung

```bash
npm install
npm run dev        # http://localhost:8080
npm run typecheck
npm run lint
npm run build
npm run preview
```

## Live-Vorschau (GitHub Pages)

Zum Testen wird bei jedem Push auf `main` zusätzlich eine kostenlose Vorschau auf GitHub
Pages veröffentlicht: <https://alohaworld42.github.io/headache-harvest/>

Dort läuft die identische App, vollständig funktionsfähig.

Der Basispfad kommt aus der Umgebungsvariable `APP_BASE` (Standard `/`, Pages-Workflow
setzt `/headache-harvest/`), Router, Manifest und Service Worker richten sich danach.

## Deployment auf Vercel

Das Repository ist als Vercel-Projekt direkt deploybar (`vercel.json` liegt bei):

- Framework: **Vite**, Build: `npm run build`, Output: `dist`
- SPA-Rewrite auf `/index.html`, Security-Header und Cache-Header sind in
  `vercel.json` konfiguriert

Der Hostingbedarf ist minimal: rein statische Auslieferung über das CDN, keine
Server-Funktionen.

### Eigene Domain

`schmerzverlauf.de` liegt bei Strato und wird über DNS-Einträge mit dem Vercel-Projekt
verbunden — Schritt für Schritt inklusive der Strato-Eigenheiten in
[`docs/domain-verbinden.md`](docs/domain-verbinden.md).

Die Domain steht im Code an einer Stelle: `SITE_URL` in `vite.config.ts` (Standard
`https://schmerzverlauf.de`). Daraus baut der Build den `canonical`-Link, die
Open-Graph-Tags, `robots.txt` und `sitemap.xml`. Für eine andere Adresse genügt
`SITE_URL=https://… npm run build`.

## Umgebungsvariablen

Die App läuft ohne jede Konfiguration vollständig. Optional, für Impressum und
Datenschutz (Build-Time, daher `VITE_`-Präfix): `VITE_LEGAL_NAME`,
`VITE_LEGAL_ADDRESS`, `VITE_LEGAL_EMAIL`, `VITE_LEGAL_VAT_ID`. Ohne sie zeigen
die Rechtsseiten einen Entwurfshinweis statt echter Angaben. Dazu optional
`VITE_KOFI_HANDLE` (Standard `sunspotter`) für den Spendenlink.

### Deployment prüfen

```bash
npm run preflight -- https://deine-domain.de
```

Prüft die laufende Instanz: Erreichbarkeit, SPA-Rewrite auf einem Direktaufruf,
dass im ausgelieferten Bundle keine Impressum-Platzhalter mehr stecken, und die
Security-Header. Nur lesend. Exit-Code ≠ 0 bei blockierenden Fehlern.

Kurzfassung des aktuellen Stands, offener Punkte und getroffener
Entscheidungen: [`docs/stand-und-naechste-schritte.md`](docs/stand-und-naechste-schritte.md).

## Wettbewerb

Eine Analyse des Marktumfelds, der Stiftung-Warentest-Kritikpunkte, des
DMKG-Kalenderstandards und der daraus abgeleiteten Positionierung liegt in
[`docs/wettbewerb.md`](docs/wettbewerb.md).

## Rechtliches

Unter `/legal/imprint`, `/legal/privacy` und `/legal/terms` liegen vorbereitete Seiten
(Impressum, Datenschutzerklärung, Nutzungsbedingungen). Sie ziehen die
Betreiberangaben aus den `VITE_LEGAL_*`-Variablen. Die Texte sind selbst
geschrieben, nicht juristisch geprüft – die Vorlagen ersetzen keine
Rechtsberatung.

Die App ist ein Selbstdokumentations-Werkzeug und kein Medizinprodukt: Sie stellt keine
Diagnose und gibt keine Therapieempfehlung.
