# Questlog Mobile (iOS / iPhone)

iOS Safari erlaubt aus Sicherheitsgründen keine echten Web-Apps über `file://` aus der Dateien-App (dort öffnet sich nur eine statische Vorschau ohne JavaScript). Mit einer der beiden folgenden Lösungen läuft Questlog sofort sauber in Safari auf dem iPhone:

## Lösung 1: Direkt von deinem Windows-PC im WLAN (ohne Account, ohne Cloud)
1. Stelle sicher, dass PC und iPhone im selben WLAN sind.
2. Starte auf dem PC per Doppelklick **[Start-iPhone-Server.bat](Start-iPhone-Server.bat)** (nutzt nur eingebautes Windows-PowerShell, keine Installation nötig; falls Windows-Firewall fragt, *Privates Netzwerk* zulassen).
3. Im Fenster wird dir direkt deine Adresse angezeigt (z. B. `http://192.168.178.25:8765/`).
4. Tippe diese Adresse auf dem iPhone in **Safari** ein → Questlog öffnet sich sofort und du kannst es über **Teilen → Zum Home-Bildschirm** ablegen.
*(Hinweis: Über `http://` im Heimnetz merkt sich Safari zwar alle deine Daten lokal, zum erneuten Laden der Seite muss der kleine Server am PC aber kurz laufen, weil iOS Offline-Service-Worker nur über `https://` erlaubt.)*

## Lösung 2: Komplett offline & unabhängig vom PC (kostenlos über HTTPS)
1. Lade den Ordner `QuestlogMobile` einmalig z. B. bei **Netlify Drop** (`app.netlify.com/drop`), **Cloudflare Pages** oder **GitHub Pages** hoch.
2. Öffne die `https://...`-Adresse auf dem iPhone in **Safari** → **Teilen → „Zum Home-Bildschirm“**.
3. Danach läuft Questlog komplett **offline auf dem iPhone** – der PC wird nicht mehr gebraucht.
