# Stand und nächste Schritte

**Geschäftsmodell geändert: Die App ist jetzt vollständig kostenlos,
Spenden-basiert über Ko-fi.** Stripe, Checkout, Lizenzschlüssel, 14-Tage-Test
und jede Paywall sind vollständig entfernt — nicht deaktiviert, sondern aus
dem Code geschnitten. Alle Funktionen (Arztbericht, CSV-Export,
Jahres-Heatmap, Medikamenten-Report, eigene Auslöser/Symptome/Medikamente,
gesamter Zeitraum in der Analyse) sind für alle Nutzer:innen frei.

Was das konkret ändert:

- `api/`, `scripts/setup-stripe.mjs`, `scripts/issue-license.mjs` sind weg.
  `scripts/preflight.mjs` prüft nur noch Erreichbarkeit, SPA-Rewrite,
  Impressum-Platzhalter und Security-Header.
- `STRIPE_*`, `LICENSE_SECRET`, `APP_URL` als Umgebungsvariablen sind
  gegenstandslos — falls in Vercel gesetzt, können sie gelöscht werden, sie
  werden von nichts mehr gelesen.
- `src/lib/pro.ts` → `src/lib/donate.ts`, nur noch `KOFI_URL`.
- AGB wurden neu geschrieben: kein Kaufvertrag, keine Widerrufsbelehrung
  (gegenstandslos ohne Kauf), ein Absatz zu Spenden über Ko-fi als
  eigenständigen Drittanbieter. Datenschutzerklärung: „Zahlungsabwicklung"
  durch „Spenden" ersetzt, keine Stripe-Datenverarbeitung mehr zu erklären.
  Nebenbei korrigiert: die Rechtswahl stand noch auf deutschem Recht, obwohl
  der Betreiber laut Impressum in Wien sitzt — jetzt österreichisches Recht.

## Offen

1. Falls in Vercel noch `STRIPE_*`/`LICENSE_SECRET`/`APP_URL` gesetzt sind:
   können gelöscht werden, schaden aber auch nicht, da nichts sie mehr liest.
2. Die Terms-Neufassung ist von mir geschrieben, nicht von einer Juristin
   geprüft — wie die bisherigen Rechtstexte auch. Vor echtem Publikum einmal
   gegenlesen lassen, insbesondere die Spenden-Klausel.
3. `npm run preflight -- https://schmerzverlauf.de` nach dem nächsten Deploy
   laufen lassen, um zu bestätigen, dass die Domain weiterhin erreichbar ist.

## Fallen

- Preflight bricht mit Exit 2 ab, wenn er gegen eine Deployment-Protection-
  SSO-Wand läuft — das ist „konnte nicht prüfen", nicht „geprüft und kaputt".
- Playwright braucht `executablePath` auf die im Container installierte
  Chromium-Version — die Build-Nummer wandert zwischen Sessions, vorher mit
  `ls /opt/pw-browsers/` prüfen statt eine alte Nummer zu kopieren.
- `vite preview --host 127.0.0.1`, sonst IPv6-Fehler.
- Bundle-Hash lokal ≠ GitHub Pages (`APP_BASE`). Deploy über den **Inhalt**
  prüfen, nicht über den Dateinamen.

## Entscheidungen, die weiter gelten

- `ProGate` ist komplett entfernt statt nur deaktiviert — eine tote
  Paywall-Komponente, die niemand mehr aufruft, wäre nur Verwirrung für die
  nächste Session gewesen.
- Encrypted-Backup-Format bleibt unverändert (AES-256-GCM, PBKDF2 310 000
  Runden); es enthielt ohnehin nie einen Lizenzschlüssel.
- `localStorage`-Keys (`headtrack.v2`, `kopfweh.lastReminder`) bewusst nicht
  umbenannt — vorhandene Einträge bei Bestandsnutzer:innen bleiben gültig.
  `AppData.license`/`.trial` existieren im Typ weiter (Altdaten-Kompatibilität
  bei `loadData`), werden aber von nichts mehr gelesen oder geschrieben.

Prüfen: `npm run typecheck && npm run lint && npm run build`.
Positionierung: [`wettbewerb.md`](wettbewerb.md).
