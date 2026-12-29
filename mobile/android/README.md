# Schmerzverlauf – privater Android-Quellkandidat (Play-Vorbereitung)

**Noch kein gebautes oder signiertes APK/AAB, kein Android-Geräte-/Emulatortest, keine Play-Veröffentlichung und keine Rechts-/Data-Safety-Freigabe.** Die bestehende Web/PWA-Version bleibt unverändert. Dieses separate native Modul bündelt ausschließlich die geprüfte statische Web-Anwendung als lokale Dateien, nicht die öffentliche Website. Paketvorschlag `de.schmerzverlauf.android`, Version 2.0.0 / Code 1, minSdk 26, targetSdk/compileSdk 36. Paketname und Signatur vor Veröffentlichung im eigenen Play-Konto verbindlich prüfen.

## Offline und Datenschutz

- Kein Internetzugriff im Manifest: explizite Entfernung einer möglichen transitiven INTERNET-Deklaration, keine Speicher-/Benachrichtigungsberechtigung. Der lokale HTTPS-Ursprung `https://appassets.androidplatform.net/app/` wird ausschließlich über WebViewAssetLoader bedient. Fremde Hosts, unerlaubte Assetpfade, allgemeiner Datei-/Content-Zugriff und externe Navigation werden verweigert. CSP, keine Service-Worker-Registrierung im nativen Build, keine eingebundenen Provider oder Tracker. Android-Manifest-Merge und tatsächliches WebView-Verhalten müssen auf realer Toolchain verifiziert werden.
- Einträge liegen im separaten lokalen App-WebView-Speicher. **Keine automatische Migration** aus Browser/PWA oder Gerätesicherung. App-Backup/Transfer wird im Manifest und durch Ausschlussregeln deaktiviert. Android-/OEM-Verhalten und tatsächliches Löschen der App-Daten prüfen. Vor Deinstallation eine eigene Sicherung erstellen. Der lokale PIN-/Gerätezugriff ist Aufgabe des Android-Systems; die App verspricht keine eigene Verschlüsselung des WebView-Speichers. Verschlüsselte Backups nutzen die bereits vorhandene lokale Kryptografie der Web-App; keine Passphrase wird an die native Datei-Hülle gesendet.
- Backup/CSV speichern und Sicherung lesen ausschließlich nach ausdrücklichem Klick in Einstellungen, zusätzlicher nativer Bestätigung und Android Storage Access Framework Dateiauswahl. `WebMessageListener` mit exakt festgelegtem Ursprung und Hauptframe, zufälliger Anfrage-ID und nur je einer offenen Aktion; native Requestcodes werden monoton vergeben, verspätete Ergebnisse nicht wiederverwendet, beim Activity-Neustart nur der nächste numerische Zähler gespeichert; keine allgemeine JavaScript-Schnittstelle, kein automatisches Auslesen, keine dauerhaften URI-Rechte. Nur konkrete Backup-/CSV-Dateinamen und maximal 1 MiB UTF-8 pro Aktion. Import nutzt exakt die vorhandene atomare Parser-/Merge-/Passwortlogik. Abbruch, falsche Antwort-ID oder Schreibfehler werden nicht als Backup-Erfolg gezählt. Ein fehlgeschlagener Dateischreibvorgang kann beim gewählten Dateianbieter eine unvollständige Datei hinterlassen; nicht als gültige Sicherung benutzen. Gerätespezifische SAF-/WebView-Transportgrenzen noch offen.
- Androids Dateiauswahl kann auch vom Nutzer bewusst ausgewählte Cloud-Dokumentanbieter anzeigen. Wähle einen **lokalen Gerätespeicher**, wenn die Sicherung das Gerät nicht verlassen soll. Die App startet keine Netzübertragung; eine gewählte externe System-Dateiablage liegt außerhalb ihrer Kontrolle. Verschlüsselte Sicherungen sind sicherer als Klartext-JSON/CSV beim Weitergeben. Keine automatische Cloud-Synchronisierung.
- Die Native-Version blendet PWA-Installationshinweise und Zahlungs-/Ko-fi-Links aus. Native Erinnerungen und Druck/PDF sind noch nicht implementiert und werden als nicht verfügbar gekennzeichnet; Arztbericht ansehen, Kalender, lokale Auswertung und Backup bleiben möglich. Der native Datenschutz-Hinweis beschreibt nur diesen Teststand, keine verbindliche Store-Datenschutzerklärung. Keine medizinische Diagnose oder Therapieentscheidung durch die App.

## Reproduzierbaren lokalen Asset-Build vorbereiten

Ein sauberer **Git-Checkout** und bereits installierte gepinnte Web-Abhängigkeiten sind Voraussetzung. Der Skriptpfad schreibt nur in einen neuen, ausdrücklich gewählten Ausgabeordner. Es liest Git-Blobs aus `HEAD`, prüft Blob-Hashes/Pfade, kopiert nur die festgelegten Web-Quellen und die native Overlay-Datei in ein separates temporäres Verzeichnis und baut dort mit `APP_BASE=/app/`. Keine ungeprüften Arbeitskopie-/Nutzerdaten, Zugangsdaten, Modelle oder Build-Artefakte aus dem Checkout. Die Original-PWA-Dateien werden nicht geändert. Die native Überlagerung ändert Backup-Dateidialoge und native UI-Hinweise nur in diesem temporären Build. Wenn der Web-Quellstand später inkompatibel ist, bricht das Patch-Prüfen ab statt stillschweigend neu zu raten.

```sh
# Vom sauber ausgecheckten Repository-Stamm. npm ci nur separat in der autorisierten Build-Umgebung.
node mobile/android/prepare-web.mjs mobile/android/app/build/generated/assets/nativeWeb
node mobile/android/prepare-web.mjs --verify mobile/android/app/build/generated/assets/nativeWeb
```

Das generierte Manifest enthält exakten Quellcommit, Quell-Blobliste und SHA-256 aller 13 geprüften Webdateien dieses Teststands. Veraltete Commits, zusätzliche Dateien, Symlinks und abweichende Hashes werden verweigert. Für eine neue Version einen frischen Ausgabeordner verwenden; wenn derselbe Gradle-Buildpfad bereits existiert, nur den eigenen vorherigen generierten Testordner entfernen, nie App-Daten oder Originale. Es werden keine Android-Tools oder Modelle automatisch heruntergeladen.

## Android-Build nur als späterer Prüfauftrag

Vorgeschlagene Toolchain: JDK 17/21, Gradle 8.13, Android SDK 36, AGP 8.13.2, AndroidX WebKit 1.12.1. Kein Gradle-Wrapper oder SDK im Repository; Kompatibilität/CDN-Artefakte müssen vor dem echten isolierten Build anhand der offiziellen Toolchain geprüft werden. `preBuild` verifiziert das Asset-Manifest des aktuellen Git-Commits.

```sh
cd mobile/android
gradle :app:assembleDebug
gradle :app:bundleRelease -PunsignedCandidate=true
```

Debug-/unsignierte Kandidaten sind keine Store-Releases. Ein späterer Release verlangt stabilen privaten Upload-Schlüssel über alle vier `SCHMERZVERLAUF_UPLOAD_*`-Variablen (siehe `app/build.gradle`); keine Schlüssel/Passwörter in Git. Erst nach Freigabe und Kontoentscheidung des Betreibers signieren/einreichen. Keine Zahlung oder Google-Play-Aktion durch diese Konsolidierung.

## Lokale Tests und offen gebliebene Abnahme

- Host-JVM: vom Modulordner `javac -d /tmp/sv-native-qa app/src/main/java/de/schmerzverlauf/android/NativePolicy.java app/src/main/java/de/schmerzverlauf/android/PickerGate.java tests/NativePolicySmoke.java`, anschließend `java -cp /tmp/sv-native-qa de.schmerzverlauf.android.NativePolicySmoke`. Alternativ `java -m jdk.compiler/com.sun.tools.javac.Main` anstelle von `javac`. 59 synthetische Herkunfts-/Pfad-/Dateiformat-/Größen- und Picker-Lebenszyklusprüfungen, keine Android-Laufzeit.
- Vom Repo-Stamm `node mobile/android/tests/source-package-check.mjs <generated-assets>`: statischer Quellvertrag, Asset-Manifest sowie Manipulation/Zusatzdatei/Symlink/veralteter Commit abgelehnt. Zweimal aus gleichem synthetischen Quellcommit gebaut, byte-identische Assets.
- Mit lokal vorhandenem Playwright/Chromium: `CHROMIUM_EXECUTABLE=/path/to/chromium node mobile/android/tests/native-web.browser.cjs <generated-assets>`. Browser bekommt ausschließlich synthetische Datensätze und eine **simulierte** native Nachrichten-Schnittstelle; alle Requests zur virtuellen Android-Origin werden aus den lokalen Dateien beantwortet und andere Requests blockiert. DE/390 px und EN/1280 px prüfen Abbruch/Fehler/fremde Antwort-ID, erfolgreichen JSON-/CSV-/verschlüsselten Export, ungültigen Import/falsches Passwort, bestätigte atomare Wiederherstellung und Reload. Kein echter Datei-Anbieter, WebView oder Gesundheitsdatensatz.
- Vor Play: echter SDK-Build inkl. Abhängigkeits-/Manifest-Audit (keine INTERNET-Berechtigung), Install-/Start im Flugmodus, reale WebView-Version und Callback-/SAF-Tests mit rein synthetischen Dateien (inkl. Abbruch, Fehler, unerlaubte Origin, Aktivitäts-/Prozesswechsel, Speichergrenze), echte lokale Backup-/Restore-/App-Löschprüfung und keine externe Verbindung. Native Benachrichtigung/PDF gesondert optional entwickeln. Betreiber-/Datenschutzkontakt, Gesundheits-App-/Data-Safety-Angaben, medizinische Abgrenzung, Store-Materialien, echte Geräte- und Freigabeprüfung bleiben offen.

Technische Referenz: [WebViewAssetLoader](https://developer.android.com/reference/androidx/webkit/WebViewAssetLoader), [WebView-Dateisicherheit](https://developer.android.com/privacy-and-security/risks/webview-unsafe-file-inclusion), [WebViewCompat](https://developer.android.com/reference/androidx/webkit/WebViewCompat). Diese Quellen erläutern die API, nicht die Abnahme unseres Android-Kandidaten.
