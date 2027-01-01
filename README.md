# Chris OS

Persönliche App mit vier Bereichen: Heute, Training, Körper und Outfit (früher „Haltung“). Eine einzige HTML-Datei, als installierbare Web-App (PWA) von Vercel: am Handy (Hauptgerät) und am PC in Chrome oder Edge (K39, K40). Ohne Konto, alle Daten bleiben auf dem Gerät; das andere Gerät bekommt sie per Backup. Für Erinnerungen kennt ein kleiner Server-Teil nur Uhrzeiten, Zeitzone und die Zustelladresse des Geräts.

## Stand

- Version 2.40 (01.01.2027): Denkt voraus. Abends steht „Morgen“ bereit (Abfahrt, Glätte, Outfit, Tasche), auch als zweite Zeile unter der letzten Erinnerung. Erkältungswelle und die beste Zeit zum Rausgehen melden sich nur, wenn es etwas zu sagen gibt. Ein Feld auf Heute trägt alles ein und beantwortet Fragen. NFC-Aufkleber tragen etwas ein, wenn man das Handy daran hält. Siehe „Denkt voraus“, „Eine Zeile“ und „Aufkleber“ unten.
- Version 2.39 (01.01.2027): Schrank, Looks und Analyse auf höchstens zwei Bildschirmen, auch mit vollem Schrank: Teile in Fächern, vier Bilder statt langer Listen, Dialoge mit Zeilen zum Aufklappen. Unerreichbarer Code ist weg. Siehe „Schrank“ unten.
- Version 2.38 (01.01.2027): Vier Bereiche statt sechs. Gesundheit, Pflege und Essen stehen zusammen unter Körper, die Einstellungen hinter einem Zeichen oben auf Heute. Alte Adressen führen an den neuen Ort. Siehe „Seiten und Adressen“ unten.
- Version 2.37.1 (01.01.2027): Figur zum Drehen: Hosenfalten und Pullover stoßen nicht mehr durch die Lage darüber, durchgehende Reißverschlüsse.
- Version 2.37 (31.12.2026): Die große Figur zum Drehen: eine Schaufensterpuppe trägt das Outfit mit den eigenen Fotos, gerechnet auf dem Gerät. Siehe „Figur zum Drehen“ unten.
- Version 2.36.1 (31.12.2026): Jede Erinnerung lässt sich auf der Nachricht abhaken („Eingenommen“ oder „Erledigt“), und Antippen führt zur passenden Zeile auf Heute. Siehe „Erinnerungen als Push“.
- Version 2.36 (31.12.2026): Neue Startseite mit vollem Datum, ausführlichem Wetter für ein oder zwei Orte, kurzer Abfrage und den drei Trainings mit ihrem Programm; die Figur öffnet sich groß. Siehe „Startseite“ unten.
- Version 2.35 (31.12.2026): Heute zeigt nur noch, was gerade dran ist, und alle Seiten sind ruhiger, siehe „Oberfläche“ unten. Medikamente und Arzttermine kommen als Nachricht, siehe „Erinnerungen als Push“.
- Version 2.34 (31.12.2026): Erinnerungen als Push-Nachricht. Die Versionen 2.17 bis 2.33 stehen in den Commit-Nachrichten und in den Abschnitten weiter unten.
- Version 2.16 (27.11.2026): Beschwerden im Tagesverlauf und nachträglich. Ein Tag hält seine Beschwerden für den ganzen Tag (wie bisher) und je Tageszeit in `health.days[Datum].tz` (Nachts 0 bis 5 Uhr, Morgens 5 bis 11, Tagsüber 11 bis 18, Abends ab 18 Uhr), etwa morgens Kopfschmerzen und abends „nichts gespürt“. `day.sym` bleibt die Summe über alle Einträge (stärkster Wert je Beschwerde) und `day.none` heißt „gar nichts“, deshalb rechnen Frühwarnung, Episoden, Verläufe, Muster, Experimente und Wochenrückblick unverändert mit dem ganzen Tag. Heute: Unter „Spürst du was?“ wählt ein Schalter die Tageszeit, vorgewählt nach der Uhr; eine gewählte Tageszeit gilt, solange die Uhr in ihr bleibt; die anderen Einträge des Tages stehen darunter. Gesundheit, Check-in: jeder frühere Tag über Pfeile oder Kalender (`hc.day`, `hc.dateIn`), ein Hinweis nennt den nachgetragenen Tag; der Tagesverlauf als Liste wählt die Tageszeit für Chips, „Keine Beschwerden“, Körperkarte, eigene Beschwerden und Fieber (`data-tz` an jedem Knopf). Außerhalb von Gesundheit gilt wieder heute. Verläufe: Im Detail einer Beschwerde „Wann am Tag“ (Tage je Tageszeit, häufigste, an wie vielen Tagen sie später am Tag fehlte), Tooltips eines Tages mit dem Verlauf. Bericht und CSV nennen die Tageszeiten („Kopfschmerzen (mittel; morgens)“). Die Experiment-Frage nennt eine Woche und länger zurück das Datum („Am 17.11. …“). Logik in `src/health.js` (`TZ`, `tzAt`, `parts`, `entry`, `tzEntry`, `syncDay`, `course`, `courseText`, `tzWords`, `entryText`), neue Tests `tests/v216.py` und `tests/health_test.js`.
- Version 2.15 (24.11.2026): Wartung ohne neue Funktionen, die eine Entscheidung brauchen. Lebensmittel-Erkennung: Wörter, die auch Adjektive sind, zählen nur allein als Getränk (`~` vor dem Namen in der Tabelle, Eigenschaft `alone`): „ein Helles“ ist Bier, „helles Brötchen“, „dunkles Brot“, „klare Brühe“, „Kurze Nudeln“, „Steak rosé“ oder „Espresso Shot“ zählen nicht mehr als Alkohol; nach einem unbekannten Wort („Spirulina Shot“) bleibt das Ganze unerkannt. Alkoholfreies wird erkannt (`AF`, `AF_OF`, `scan` um `scanText`): „alkoholfreier Sekt“, „Radler alkoholfrei“, „Virgin Mojito“, „Bier 0,0 %“ werden zur alkoholfreien Variante statt zu zwei Einträgen, einer davon mit Alkohol; Malzbier, Kindersekt und Ingwerbier haben keinen Alkohol. Wörter auf „speise“ sind kein Eis mehr; ein Name, der mit einem Zahlwort beginnt („halbes Hähnchen“), geht der Menge vor. 49 Einträge mehr (417), unter anderem Erdbeer- und Maibowle, Sangria, Feuerzangenbowle, Eierlikör, Hard Seltzer, Raclette, Fondue, Leberkäsweck, Spundekäs, Kochkäse, Bethmännchen, Germknödel und Dampfnudeln, Götterspeise, Rote Grütze, Eiskaffee, Kokoswasser, Iso-Drink, Protein-Pancakes. Eigene Lebensmittel bearbeiten: Die Zahlenfelder bekamen „17,5“ oder „1.155“, blieben leer oder zeigten 1,155, und Speichern machte die Werte zu 0; jetzt stehen sie mit Punkt drin. Am Handy (360 px) ragte im Reise-Detail „Hinzufügen“ der Packliste aus der Seite und im Dialog der Ortssuche „Suchen“ aus dem Dialog (`.search.grow` darf schrumpfen); alle 33 Dialoge sind bei 360 px geprüft. Raum: Eine angefangene Gesprächsvorbereitung übersteht Neuaufbau und App-Wechsel und wird beim Reiterwechsel, beim Schließen und beim Seitenwechsel gespeichert wie beim Zurück (`vtPrepKeep`; `vtPrepSync` meldet Änderungen und setzt nur dann `updated`; `vaultOpened` wartet auf ein laufendes Speichern).
- Version 2.14 (23.11.2026): Wartung ohne neue Funktionen, die eine Entscheidung brauchen. Lebensmittel-Erkennung genauer: 60 Lebensmittel und Gerichte mehr (368, viele für die Weihnachtszeit wie Stollen, Lebkuchen, Dominosteine, gebrannte Mandeln, Maronen, Langos, Kinderpunsch, dazu Gans, Ente, Wild, Haxe, Döner-Imbiss, Knödel, Desserts, Protein-Produkte); ein Tippfehler führt nie mehr zu Alkohol (`fuzzy` überspringt Einträge mit `a`), und zusammengesetzte Wörter brauchen einen Vorderteil von mindestens drei Buchstaben, ein Endteil aus drei Buchstaben zählt nur bei `eis`, `tee` und `dip` (`SHORT_HEADS`). Vorher wurden „Marzipan“ zu IPA, „Sprite“ zu Spritz und „Kinderpunsch“ zu Glühwein, also Alkohol, „weiß“ zu Eis, „Erdbeereis“ zu Reis. Training, Verlauf stürzte ab, sobald das Dehnen Morgens oder Abends mit dem Timer zu Ende lief (`routineLog` mit `id: 'dehnen'` ohne Routine). Lange Knöpfe brechen am Handy um, statt die Seite seitlich zu verschieben (`.btn` mit `max-width: 100%`, bis 520 px Breite `white-space: normal`). Speicher: Einstellungen, Daten zeigt „Speicher auf diesem Gerät“ (Einträge gegen etwa 5 MB, Fotos, ob der Browser die Daten dauerhaft hält); die App bittet beim Start per `navigator.storage.persist()` darum; ab 85 % steht ein Hinweis auf Heute; scheitert das Speichern, bleibt ein Hinweis mit „Backup speichern“ stehen, bis es wieder klappt.
- Version 2.13 (23.11.2026): Der Check-in im Raum übernimmt Schlaf, Schlafqualität und Energie aus „Wie geht’s dir?“ (K59), solange sie im Raum nicht eingetragen sind; Anspannung nicht. Übernommene Werte sind als „übernommen“ markiert, in der Tabelle der letzten 14 Tage kursiv. Gespeichert wird im Raum erst mit der ersten eigenen Angabe des Tages; dann merkt sich der Eintrag in `src` je Feld `hc` (übernommen, folgt späteren Korrekturen im normalen Check-in, nachgezogen beim Öffnen per `ciSync`) oder `du` (im Raum gesetzt oder geleert). Aus dem Raum fließt nichts zurück. Logik in `ciFrom`, `ciView`, `ciSet` und `ciSync` (`src/ui-vault.js`).
- Version 2.12 (23.11.2026): Verschlüsselter Raum. Kein Menüpunkt und keine Route: sieben schnelle Tipps auf die Versionszeile unter Einstellungen öffnen das Tor (`about.tap`). Inhalt liegt nur als Chiffrat in `S.vault` (AES-256-GCM); der zufällige Datenschlüssel ist mit einem Schlüssel aus der Passphrase (PBKDF2-SHA256, 600.000 Runden) verpackt und je Gerät mit einem Schlüssel aus dem Passkey (WebAuthn PRF, HKDF); das Gerät merkt sich seine Credential-Id in `localStorage chrisos.vk`. Inhalt nur im Speicher, solange der Raum offen ist; zu beim Seitenwechsel, nach einer Minute im Hintergrund und per Knopf. Module: Chronik mit Ausgangslage, Einträgen und systemischer Einordnung, Muster mit Matrix, Gesprächsvorbereitung entlang vier Prinzipien mit lokalem Entwurf-Check, Türschwellen-Reset mit Atemführung, Check-in mit Motivations-Check; Import und Export im Format des Resonanzraum-Exports. Logik in `src/vault.js` (`Vault`), Oberfläche in `src/ui-vault.js`. Noch ohne KI (K58).
- Version 2.11 (22.11.2026): Reisen mit Packliste (K52) als Reiter „Reisen“ unter Outfit. Reise anlegen mit Zielsuche (Open-Meteo Geocoding), Von und Bis, Art (privat oder Arbeit). Wetter am Ziel: Vorhersage bis 15 Tage voraus (`api.open-meteo.com`, Tageswerte mit gefühlter Temperatur), für spätere Reisen die Werte derselben Wochen im Vorjahr aus dem Archiv (ERA5, ±7 Tage, ein Mittel für alle Tage). Je Tag ein Outfit aus dem Schrank über die Engine, mit Abzug für jedes neue Teil im Koffer und Budgets (Hemden einmal, Strick und Hosen drei Tage, höchstens zwei Paar Schuhe, eine Jacke, ab acht Tagen Wäsche unterwegs, Teile in der Wäsche zählen mit); Anlass je Tag änderbar. Packliste mit Kleidung (Stückzahlen), Kulturbeutel (vorhandene Produkte, Werkzeug für Rhythmen, die in die Reise fallen), Medikamenten (Einnahmen gezählt), Sonstigem (Papiere, Ladegerät, Schirm bei Regen, Sonnenschutz bei Wärme, Laptop bei Arbeit) und Eigenem; abhaken, zurücksetzen. Hinweis auf Heute binnen einer Woche vor der Reise und unterwegs. Logik in `src/trip.js` (`Trip`), Oberfläche in `src/ui-trip.js`, Daten `S.trips`.
- Version 2.10 (21.11.2026): Der Wochenrückblick am Montag zeigt eine Zeile zum Experiment (K51): Lief in der Vorwoche eines, steht dort, an wie vielen Tagen dieser Woche die Regel eingehalten wurde (offene Tage mitgezählt), dazu der Zwischenstand von bis zu zwei Werten (Tage mit Regel gegen die Tage davor, zuerst die mit Unterschied); ein in der Woche beendetes Experiment steht mit seinem Ergebnis in Worten. Die Zusammenfassung nennt „Experiment an 4 von 5 Tagen“, unten führt „Experiment ansehen“ zu Gesundheit, Experimente. Logik in `Exp.week`, `Exp.weekText`, `Exp.weekSum` (`src/exp.js`).
- Version 2.9 (20.11.2026): Selbstexperimente unter Gesundheit, Experimente. Eine Regel für 7 bis 28 Tage (Vorlagen: Bettzeit aus dem Profil, kein Kaffee nach 14 Uhr, morgens etwas essen, 2 Liter trinken, abends dehnen, kein Alkohol, oder eine eigene Regel), dazu Werte aus dem Check-in (Schlaf, Schlafqualität, Befinden, Energie, Stress, Atem, Tage mit Beschwerden oder mit einer bestimmten Beschwerde) und eine Erwartung. Abhaken im Check-in auf Heute (gestern zuerst, heute ab einer passenden Uhrzeit) und im großen Check-in; Kaffee nach der Uhrzeit, Frühstück, Trinkmenge, Abend-Dehnen und Alkohol erkennt die App aus Ernährungsprotokoll, Check-in und Training, Abgehaktes geht vor. Vergleich der Tage mit Regel mit genauso vielen Tagen davor (Schlaf zählt für die Nacht danach, bei Abend-Regeln alles vom Tag danach), mindestens vier Tage je Seite, Schwellen je Wert plus Effektstärke; Ergebnis als Zeilen mit Hantel-Diagramm, Tag für Tag als kleine Diagramme mit Fläche für das Experiment, Fazit, Kalender-Erinnerung (.ics), Abschnitt im Bericht für den Arzt. Pollen auf die eigenen Arten beschränkbar (K48): aus den Angaben zu Allergien oder gewählt unter Verläufe und Einstellungen; Heute nennt nur diese, die Verläufe stellen sie vorn und vergleichen die Beschwerden nur mit ihnen.
- Version 2.8 (20.11.2026): Wochenrückblick auf Heute, montags bis mittwochs, einklappbar und ausblendbar: Schlaf, Beschwerden, Training, Eiweiß und Outfit-Tage der Vorwoche gegen die Woche davor, ein Satz je Bereich, dazu ein Hinweis aus den Verläufen. Wetter, Pollen und Luftqualität je Tag für den Wohnort von Open-Meteo (Air Quality API mit Pollen aus CAMS, Forecast mit past_days, ältere Tage aus dem Archiv), leise gespeichert in `S.env`; Pollen ab mäßig und schlechte Luft stehen oben auf Heute. Unter Gesundheit, Verläufe ein Panel „Wetter, Pollen und Luft“ auf derselben Zeitachse wie die Beschwerden, mit Zusammenhängen; Kälte, Temperatursturz, fallender Luftdruck, Luftqualität und Pollen je Art zählen im Detail einer Beschwerde als Einflüsse.
- Version 2.7 (20.11.2026): Ernährungsprotokoll unter Training, Ernährung. Der Nutzer tippt, was er gegessen hat („2 Eier, Brot mit Käse“, „Skyr 250 g“, „Kaffee mit Milch“); die App erkennt offline Lebensmittel, Mengen, Beilagen nach „mit“, Tippfehler und rohe Varianten aus einer Tabelle mit rund 300 Lebensmitteln und Gerichten und rechnet Kalorien, Eiweiß, Kohlenhydrate, Fett und Ballaststoffe. Eigene Lebensmittel, gemerkte Portionen und Mahlzeiten, Schnellwahl aus den eigenen Worten, CSV. Eiweiß sitzt jetzt in der Training-Kachel auf Heute (mit Eingabefeld). Unter Gesundheit, Verläufe: Kennzahlen, Beschwerden je Tag oder Woche, Schlaf und Infekt-Anzeichen auf einer Zeitachse, häufigste Beschwerden, Körperkarte nach Häufigkeit, Wochentage, Befinden, Energie und Stress, eine Beschwerde im Detail mit Zusammenhängen. Kaffee, Alkohol, Knoblauch, spätes Essen und lange Pausen aus dem Protokoll zählen für die Muster mit.
- Version 2.6 (20.11.2026): Heute mit einklappbaren Kacheln (Outfit, Wie geht’s dir, Erinnerungen, Training). Sie starten zu, zeigen eine Zeile Zusammenfassung und merken sich für die Sitzung, was offen ist; Eiweiß bleibt offen. Check-in mit sichtbarem „Gespeichert …“, das nach jeder Angabe kurz aufleuchtet, auch für „Gestern insgesamt“. Im Gym-Plan lassen sich Gerät oder Ort und Startgewicht je Übung anpassen (K8). Der Kleiderschrank erkennt ähnlich geschriebene Marken und gleicht sie auf Wunsch an (K5). Marken stehen in Liste und Figur einheitlich so, wie sie eingetragen sind.
- Version 2.5 (19.11.2026): Zwei Geräte. Handy als Hauptgerät, PC ebenfalls über die Web-Adresse (K39, K40). Die App merkt sich den Datenstand (letzte Änderung, letztes Backup, zuletzt eingespieltes Backup mit Gerät und Uhrzeit), warnt vor dem Einspielen, wenn dabei Änderungen verloren gingen oder das Backup älter ist, und zeigt am Zweitgerät, wenn sein Stand alt ist oder dort Einträge stehen, die am Hauptgerät noch fehlen. Backup-Dateien tragen Uhrzeit und Gerät im Namen. Am Windows-PC heißt die Sperre „Sperre mit Windows Hello“.
- Version 2.4 (19.11.2026): Handy-Version als PWA auf Vercel mit Fingerabdruck-Sperre (Passkey), offline und Update auf Knopfdruck. Ohne Startdaten: Auf einem Gerät ohne Daten startet die App mit „Backup einspielen“, am PC wie am Handy (K38). Der öffentliche Code ist ohne Kommentare und ohne persönliche Sätze (K37).
- Version 2.3: Ankleide-Figur am Outfit-Vorschlag mit Teile-Liste und Marke.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/parser.js` | Kleiderliste und Excel einlesen, Farben, Kategorien (`window.WardrobeParser`) |
| `src/garments.js` | SVG-Silhouetten der Teile (`window.Garments`) |
| `src/figure.js` | Ankleide-Figur: `Figure.svg(outfit, { attr, label, cls })`, `Figure.parts`, `Figure.named`; `Figure.spec` beschreibt dasselbe Outfit für die Figur in 3D |
| `src/3d/` | Figur zum Drehen (siehe unten), wird zu einer eigenen Datei `figur3d.js`, die erst beim Öffnen der großen Figur lädt |
| `src/engine.js` | Datum, Wetter, Outfit-Logik (Kombinationen, Bewertung, Teile-Tausch), Training, Pflege (`window.Engine`) |
| `src/env.js` | Wetter, Pollen und Luft je Tag: Belastungsstufen (Pollen nach MeteoSchweiz, Europäischer Luftqualitätsindex), Tageswerte aus Stundenwerten, was abgefragt wird (`need`), Adressen, Einflüsse für die Muster (`tests`), Überblick (`summary`) (`window.Env`) |
| `src/weather.js` | Wetter für Heute: Abfrage, jetzt gemessen oder aus der Stundenvorhersage, Tageswerte mit Regenzeiten, Wind, Sonne, Texte; Ortssuche (`search`) (`window.Weather`) |
| `src/food.js` | Ernährung: Lebensmitteltabelle (Werte je 100 g), Texterkennung `Food.parse(text, { foods, portions, meals })`, Tagessummen, Faktoren für die Muster (`window.Food`) |
| `src/health.js` | Gesundheit: Symptome, Tageszeiten (`TZ`, `parts`, `tzEntry`, `syncDay`, `course`), Frühwarnung, Schlafkonto, Vorsorge, Heimtraining, Kalender-Dateien, Verläufe (`trend`, `symDetail`), höchstens drei Sätze über einen Zeitraum (`noticed`) (`window.Health`) |
| `src/exp.js` | Selbstexperimente: Vorlagen, Messgrößen, Anlegen (`create`), Tage und Zustand, Frage im Check-in (`askDay`), Erkennung aus vorhandenen Daten (`auto`, `kept`), Vergleich (`evaluate`), Wörter, Erinnerung, Vorschläge aus den eigenen Daten (`hints`), Zeile für den Wochenrückblick (`week`, `weekText`) (`window.Exp`) |
| `src/app.js` | Oberfläche, Router, Speicher, Migration, Diagramme (`SVGR` und `HOVER` je Diagrammtyp). Der Marker `/*@@UI_HEALTH@@*/` wird beim Build durch alle `ui-*.js` ersetzt (Reihenfolge in `build.py`); sie teilen sich den Scope von `app.js` |
| `src/ui-today.js` | Heute: Datum, Wetter, Figur, kurze Abfrage, Punkte zum Abhaken, drei Trainings, Erledigtes (siehe „Startseite“) |
| `src/ui-body.js` | Körper: die letzten vier Wochen, Verlauf (Hinweise, Infekte, Atem), Arzt (Termine, Medikamente, Vorsorge, Bericht), Pflege; dazu das Training zuhause in seiner Zeile unter Training |
| `src/ui-health.js` | Check-in, Beschwerden, Dialoge für Ärzte, Termine und Medikamente, Bericht, Frühwarnung, Pflege-Erinnerungen |
| `src/mob.js`, `src/pose.js`, `src/ui-mob.js` | Dehnen und Mobilität: Regeln und Übungen, gezeichnete Figur, Oberfläche mit Timer (siehe unten) |
| `src/ui-style.js` | Outfit: einzelnes Teil tauschen, Inspiration |
| `src/ui-ward.js` | Outfit: Schrank mit Teilen und Looks, eigene Outfits, Analyse (siehe „Schrank“) |
| `src/closet.js`, `src/ui-closet.js` | Fotografierter Kleiderschrank: Logik; Dialoge für Look und Teil, Großansicht, Einlesen, Fotoreihe, Einkauf |
| `src/ui-figure.js` | Outfit: Umschalter Figur oder Teile, Teile-Liste mit Marke, Tausch und Auswahl an der Figur; große Ansicht (`figZoom`) mit Fotos und Details je Teil |
| `src/ui-food.js` | Ernährung: Eingabe mit Live-Erkennung, Tagesbilanz, Liste, Dialoge, eigene Lebensmittel und Mahlzeiten, CSV |
| `src/ui-trends.js` | Körper, Verlauf: Schlaf, Beschwerden und Gewicht auf einer Zeitachse, „Aufgefallen“, dahinter Matrix der Beschwerden, einzelne Beschwerde, Körperkarte, Wochentage, Wetter, Pollen und Luft |
| `src/ui-review.js` | Heute: Wochenrückblick (montags bis mittwochs) und Monatsrückblick (1. bis 5.) als Zeile zum Aufklappen |
| `src/trip.js` | Reisen: Anlegen, Tage, Anlass, Wetter am Ziel (`wxUrl`, `wxDaily`), Kontext, Outfits mit wenig Gepäck (`plan`), Packliste (`list`), Fortschritt, Zeile für Heute (`window.Trip`) |
| `src/ui-trip.js` | Outfit, Reisen: Liste, Dialog mit Zielsuche, Detail mit Tagen und Packliste, Hinweis auf Heute, Wetter laden |
| `src/vault.js` | Verschlüsselter Raum: Schlüssel aus Passphrase und PRF, Datenschlüssel verpacken, Inhalt lesen und schreiben, Datenmodell, Import und Export, Klang-Check, Motive (`window.Vault`) |
| `src/ui-vault.js` | Verschlüsselter Raum: verstecktes Tor, Einrichten und Öffnen, Chronik, Muster, Gespräch, Türschwelle, Check-in, Mehr |
| `src/ui-exp.js` | Körper, Experimente: Vorlagen, Dialog, laufendes Experiment mit Tagen, Ergebnis mit Hantel-Diagramm und Tag für Tag, Zeile im Check-in, Abschnitt im Bericht |
| `src/remind.js`, `src/ui-remind.js` | Erinnerungen als Push: Zeiten, Texte und Plan (auch im Service Worker), Oberfläche mit Einschalten, Test und Ausschalten (siehe unten) |
| `src/ahead.js`, `src/ui-ahead.js` | „Morgen“: Glätte, Scheiben, Jacke, Tasche und die Zeile für die Nachricht (auch im Service Worker); Seite, Weg ins Büro, Zeile am Abend |
| `src/wave.js`, `src/ui-wave.js` | Erkältungswelle: offene Wochenzahlen des Robert Koch-Instituts lesen, einordnen, Kurve; Zeile auf Heute und Seite unter Körper, Verlauf |
| `src/line.js`, `src/ui-line.js` | Eine Zeile: Text in Einträge oder Antworten übersetzen (`window.Line`); Feld, Vorschau, Ausführen mit Rückweg |
| `src/ui-tags.js` | Aufkleber: Adresse ausführen, Bestätigung, Seite in den Einstellungen, NFC beschreiben |
| `server/` | Server-Teil der Erinnerungen, landet als `api/` im Web-Build (siehe unten) |
| `src/styles.css` | Design (Archivo, Denimblau, Oliv, Cognac; hell und dunkel) |
| `fonts/` | Schrift Archivo (SIL Open Font License 1.1) |
| `build.py` | Baut `dist/haltung.html` (Tests, mit Startdaten), `dist/chris-os.html` (PC-Datei ohne Startdaten, seit K40 nur noch Reserve) und `dist/web/` (Web-App für Handy und PC, bereinigt per esbuild) |
| `pwa/` | Handy-Version: Sperre per Passkey (`lock.js`, 60 Sekunden), Offline und Update (`pwa.js`, `sw.js`), Manifest, Icons, `vercel.json` mit CSP |
| `dist/web/` | Öffentlicher Web-Build, liegt im Repository; Vercel veröffentlicht ihn bei jedem Push auf `main` |
| `tools/` | `make_site.py` stellt die Web-Seite zusammen, `icons.js` erzeugt die Icons |
| `tests/` | Playwright-Tests, Node-Tests, erfundene Testdaten in `tests/fixtures/`, `serve_web.py` liefert den Web-Build mit den Vercel-Headern aus |
| `dev/figur-vorschau/` | Vorschau der Figur mit Beispiel-Teilen |
| `dev/figur-3d/` | Werkbank für die Figur in 3D: erfundene Outfits und Fotos nebeneinander als Bild |

## Bauen

```bash
python3 build.py                                    # alle drei Ziele, Test-Build mit dem erfundenen Test-Seed
python3 build.py --seed <datei>                     # Test-Build mit anderen Startdaten
python3 build.py --min                              # Test-Build ebenfalls bereinigt, um die Tests gegen den Web-Code laufen zu lassen
CHRISOS_DENYLIST=/pfad/sperrliste.txt python3 build.py   # Web-Build zusätzlich auf persönliche Begriffe prüfen
```

- Nur der Test-Build enthält Startdaten. PC- und Web-Version starten auf einem Gerät ohne Daten mit „Backup einspielen“ (K38); einen persönlichen Seed braucht es nicht mehr.
- `dist/web/` entsteht aus denselben Quellen, bereinigt mit esbuild (ohne Kommentare), plus Manifest, Icons, Service Worker und `vercel.json`. Die Version im Service Worker ist `VERSION` aus `app.js` plus ein Hash des Inhalts; jede Änderung löst auf dem Handy den Hinweis „Neue Version bereit“ aus.
- `build.py` bricht ab, wenn im Web-Build Startdaten, Testnamen, Geburtsdaten oder Kommentare stehen. Die Sperrliste mit persönlichen Begriffen liegt bewusst nicht im Repository.
- Migrationen dürfen keine persönlichen Daten aus Startdaten voraussetzen. Ohne Seed laufen sie gegen leere Listen.

## Testen

Voraussetzungen: Python 3 mit Playwright, Google Chrome unter `/usr/bin/google-chrome`, Node, esbuild. Wetter, Pollen, Luftqualität und Ortssuche (Open-Meteo) werden gemockt (`run.env_routes` für die Umweltabfragen). Aus dem Repository-Ordner starten:

```bash
python3 build.py
python3 tests/v3.py          # Migration 2.0 auf 4, Teile-Tausch, Inspiration, Gesundheit
python3 tests/v2.py          # Gesundheit, Ärzte, Medikamente, Bericht, Heimtraining, Dehnen, Backup
python3 tests/interact.py    # Outfit, Training, Foto, Import, Backup
python3 tests/v2_mobile.py   # Handygröße hell und dunkel
python3 tests/figur.py       # Ankleide-Figur: Umschalten, Antippen, Tauschen, Marke, Umriss, Handy
python3 tests/v2_migrate.py  # Migration aus 1.1
python3 tests/test_pwa.py    # Handy-Version mit CSP: Begrüßung, Backup-Import, Sperre, Fehlversuch, Daten löschen, offline, Update
python3 tests/pc_start.py    # PC-Datei ohne Startdaten (nach test_pwa.py, nutzt dessen Backup)
python3 tests/zwei_geraete.py # Handy (Android) und PC (Windows) im Wechsel: Datenstand, Hinweise, Warnungen, Windows Hello (nach test_pwa.py)
python3 tests/v26.py         # Klappzeilen auf allen Seiten auf und zu, Übung anpassen, Marken angleichen
python3 tests/v27.py         # Ernährungsprotokoll, Verlauf unter Körper
python3 tests/v28.py         # Wochenrückblick, Wetter, Pollen und Luft je Tag, Verläufe mit Umwelt, Archiv, Störung, Web-Build unter der CSP (nach test_pwa.py)
python3 tests/v29.py         # Selbstexperimente (anlegen, abhaken, erkennen, Ergebnis, Bericht), eigene Pollenarten, Web-Build unter der CSP (nach test_pwa.py)
python3 tests/v210.py        # Experiment im Wochenrückblick: laufend mit Zwischenstand, beendet mit Ergebnis, ohne Experiment keine Zeile
python3 tests/v211.py        # Reisen mit Packliste: anlegen mit Zielsuche, Outfits je Tag, Anlass ändern, Packliste, Heute-Hinweis, Vorjahreswerte, bearbeiten, löschen
python3 tests/v212.py        # Verschlüsselter Raum: Einstieg, Einrichten, Import, Chronik, Muster, Vorbereitung, Türschwelle, Check-in, Schließen, PRF am PC (startet einen http.server auf localhost)
python3 tests/v213.py        # Check-in im Raum mit Schlaf, Schlafqualität und Energie aus „Wie geht’s dir?“: markiert, eigene Werte und Leeren, Korrektur folgt, nichts fließt zurück, Export
python3 tests/v216.py        # Beschwerden je Tageszeit auf Heute und im Tageseintrag, Nachtragen für frühere Tage, Körperkarte, Fieber, Rückgängig, schlichte Form, „Wann am Tag“ in den Verläufen, Bericht und CSV, alles bei 360 px
python3 tests/v215.py        # Alle Dialoge bei 360 px, eigene Lebensmittel bearbeiten ohne Wertverlust, Reise-Detail am Handy; Raum bei 360 px; Gesprächsvorbereitung übersteht Neuaufbau, Reiterwechsel, Schließen und Seitenwechsel
python3 tests/v214.py        # Ein Jahr erfundener Daten: Datenmenge, Zeit je Seite, kein seitliches Herausragen bei 360 px, Training-Verlauf mit Dehnen; Speicherzeile, Hinweis ab 85 %, Hinweis bei Speicherfehler mit Backup
python3 tests/v234.py        # Erinnerungen als Push: einschalten, Testnachricht, Text und Abhaken im Service Worker, ändern, Fehler, ausschalten
python3 tests/v235.py        # Punkte zum Abhaken morgens und abends, Bereiche aus und ein, alle Seiten zu und offen bei 360 px, Wörter je Seite, PC; Medikamente und Termine als Nachricht im Web-Build (einzelne Teile mit Namen, z. B. `python3 tests/v235.py abends`)
python3 tests/v240.py        # Morgen, Zeit zum Rausgehen, Erkältungswelle, eine Zeile (jeder Eintrag samt Rückgängig), Aufkleber; im Web-Build die Nachricht am Abend, NFC beschreiben, Sperre, zwei Fenster (einzelne Teile mit Namen)
python3 tests/v237.py        # Figur zum Drehen: drehen, vergrößern, antippen, Speicher, Fotos, Web-Version ohne Netz, ohne WebGL, PC
python3 tests/v238.py        # Vier Bereiche: Menü, Zeichen für die Einstellungen, alle alten Adressen (geöffnet, angetippt, aus einer Nachricht), Zurück, Budget und Höhe je Seite, Körper, Verlauf, Arzt, Einstellungen, Schrank; jede Aktion von 2.37 gibt es noch, Blättern ändert keinen Eintrag (einzelne Teile mit Namen, z. B. `python3 tests/v238.py adressen`)
node tests/figur3d_test.js   # Figur in 3D ohne Browser: jede Art von Teil, Lagen übereinander, Fotos, mehrere Worker (rund 2 Minuten)
python3 tests/v236.py        # Startseite: Datum, Wetter an ein und zwei Orten, Ortssuche, kurze Abfrage, Symptome, drei Trainings, große Figur mit Fotos und Details, abends, PC
node tests/push_test.js      # Erinnerungen: Zeiten, Texte, Plan, Medikamente, Termine; Server mit nachgestellten Diensten (anmelden, pünktlich klingeln, fremde Geräte, Ausfälle)
node tests/food_test.js      # Lebensmitteltabelle (Energie plausibel), Texterkennung, Summen, Faktoren, Verläufe, seit 2.14 kein Alkohol aus Tippfehlern oder Wortteilen, seit 2.15 auch nicht aus Adjektiven („helles Brötchen“) oder Alkoholfreiem
node tests/weather_test.js   # Wetter für Heute: jetzt, Regenzeiten, Wind, Sonne, Texte, beste Zeit zum Rausgehen; Ortssuche mit Gemeinde und Entfernung
node tests/ahead_test.js     # Morgen: Glätte, Scheiben, Regen auf dem Weg, Jacke wie im Outfit, Texte
node tests/wave_test.js      # Erkältungswelle: Datei lesen, Wochen, Stufen, Regionen, Kurve, was zählt
node tests/line_test.js      # Eine Zeile: Zahlen, Beschwerden, Tage im Text, jedes Lebensmittel bleibt Essen, Pflege, Kleidung, Fragen; 6.000 zufällige Zeilen ohne Absturz
node tests/env_test.js       # Pollen-Stufen, Luftqualität, Tageswerte, was abgefragt wird, Einflüsse, Vergleich mit Beschwerden, eigene Pollenarten
node tests/exp_test.js       # Selbstexperimente: Anlegen, Tage, Frage, Erkennung, Vergleich, Wörter, Erinnerung, Vorschläge, Zeile für den Wochenrückblick
node tests/trip_test.js      # Reisen: Anlegen, Anlass, Wetter-Adressen und Tageswerte, Kontext, Budgets, Plan, Packliste, Zeile für Heute
node tests/health_test.js    # Tageszeiten: Einträge, Tagessumme, schlichte Form, Verlauf in Worten, „Wann am Tag“; Episoden, Verläufe und Frühwarnung mit der Tagessumme; Sätze unter „Aufgefallen“
node tests/vault_test.js     # Verschlüsselter Raum: Schlüssel, Verpacken, Lesen und Schreiben, Import und Export, Matrix, Motive, Klang-Check
python3 tests/v239.py        # Schrank in Fächern, Suche, Klären, Wäsche; Looks nach Tag und Anlass, Filter; eigene Outfits, Analyse, Inspiration, Einkauf; voller Schrank mit 80 Teilen und 1.000 Looks
python3 tests/v217.py        # ebenso v218 bis v233: je Version ein Test, was er prüft, steht in seiner ersten Zeile
python3 tests/dichte.py       # kein Test: misst Wörter, Tippflächen und Kästen auf dem ersten Bildschirm und die Höhe jeder Seite; `--voll` mit vollem Kleiderschrank
python3 dev/figur-vorschau/build_preview.py && python3 dev/figur-vorschau/tests/test_preview.py
```

Ziel bei jedem Test: keine Konsolenfehler. `test_pwa.py` liefert den Web-Build über `tests/serve_web.py` mit den Headern aus `vercel.json` aus; Playwrights `wait_for_function` scheitert dort an der CSP (kein `unsafe-eval`), deshalb wartet der Test per `evaluate`. Zum Ausprobieren im Browser: `python3 tests/serve_web.py`, dann http://localhost:8766/ öffnen.

## Veröffentlichen

- Vercel-Projekt `chris-os` im Team von kaironv1 (Hobby-Tarif), verknüpft mit diesem Repository. Einstellungen: Root Directory `dist/web`, kein Framework, kein Build-Befehl. Jeder Push auf `main` geht online; `ignoreCommand` in `vercel.json` überspringt Pushes, die `dist/web/` nicht ändern.
- Ablauf: Quellen ändern, `python3 build.py`, alle Tests, `dist/web/` mit committen, pushen.
- Die Adresse bleibt fest: Daten und Passkey hängen an ihr. Ein Umzug heißt einmal Backup einspielen und Sperre neu einrichten.

## Daten

- localStorage `haltung.v1` (Zustand `version: 4`; der Schlüssel bleibt trotz neuem Namen), `haltung.wetter`; IndexedDB `haltung-fotos`.
- Ansicht am Outfit-Vorschlag in `settings.outfitView` (`figur` oder `teile`, leer heißt Figur).
- Offene Zeilen in sessionStorage `chrisos.open` (nur für die Sitzung, Standard: alle zu). Der Schlüssel `*` öffnet alle: So kommen die Tests über `run.setup()` an die Inhalte; `setup(..., unfold=False)` prüft den Standard.
- Bereiche in `settings.areas` (seit 2.35): `{ exp: true, reisen: false, … }`, nur was umgeschaltet wurde. Ab Werk aus sind Experimente, Inspiration und Einkaufslisten (`AREA_OFF` in `app.js`); Ausschalten löscht nichts.
- Beschwerden je Tageszeit (seit 2.16): `health.days[Datum].tz` mit den Schlüsseln `ganz` (ohne Tageszeit), `nacht`, `morgen`, `tags`, `abend`, je `{ sym, none, t }`. Nur Tage mit mindestens einer Tageszeit haben `tz`; bleibt nur `ganz`, kehrt der Tag in die schlichte Form zurück (`syncDay`). `sym` und `none` des Tages rechnet `syncDay` nach jeder Änderung aus den Einträgen neu; wer `tz` ändert, ruft danach `Health.syncDay(day)` auf.
- Ernährung in `nutrition` (seit 2.7): `log[Datum]` mit Einträgen (`name`, `key`, `g`, `amt`, `kcal`, `p`, `c`, `f`, `fib`, `slot` frueh, mittag, snack oder abend, `time`, `seg` als eigene Schreibweise, `def` für Standardportion, `cups` für Kaffee), `foods` (eigene Lebensmittel, Werte je 100 g, `dp` Portion), `portions` (gemerkte Portion je Lebensmittel), `meals` (gemerkte Mahlzeiten). Eiweiß am Tag = Protokoll plus `training.protein[Datum]` (Schnelleinträge und Korrekturen, auch negativ). Kalorien-Ziel in `settings.kcalGoal` (leer oder 0 heißt ohne).
- Selbstexperimente in `health.exps` (seit 2.9): je Experiment `id`, `tpl` (Vorlage), `rule`, `at` (Uhrzeit in der Regel, etwa Bettzeit), `free` (frei formulierte Regel ohne Erkennung), `when` (`abend` oder `tag`), `measures` (z. B. `sleepQ`, `sym`, `sym:kopf`), `expect`, `days`, `start`, `end`, `stopped`, `log` (Datum: wahr oder falsch, abgehakt), `verdict` (`besser`, `gleich` oder `schlechter`, das eigene Fazit), `created`. Eigene Pollenarten in `health.profile.pollen` (`er`, `bi`, `gr`, `bf`, `am`; leer heißt alle; ohne Eintrag gelten die Arten aus `health.record.allergies`).
- Übungen in `training.exercises`: `where` (Gerät oder Ort) und `start` (Startgewicht) sind in der App änderbar; Speichern löscht `estimate`.
- Als verschieden markierte Marken in `meta.dismissed['brand:<schlüssel>']`.
- Backup-Datei `chris-os-backup-<Datum>-<Uhrzeit>-<handy|pc>.json`, intern `app: 'haltung'`, dazu `exported` (Zeitpunkt) und `device` (Gerät).
- Datenstand in `meta`: `changedAt` (letzte Änderung; `save(true)` zählt nicht, etwa beim Backup oder Ein- und Ausblenden), `savedAt` (letztes Backup), `restored` mit `at`, `exported` und `from` (zuletzt eingespieltes Backup). Hauptgerät in `settings.mainDevice` (`handy` oder `pc`, leer heißt Handy). Das Gerät selbst erkennt die App am Browser (Android oder iPhone heißt Handy).
- Speicher (seit 2.14): localStorage fasst je Adresse etwa 5 Millionen Zeichen (Chrome: 5 × 1024 × 1024, Schlüssel mitgezählt); ein Jahr Einträge sind rund 1 MB (`tests/v214.py`). `lsUsed()` zählt alle Schlüssel, `storageRow()` zeigt die Belegung unter Einstellungen, Daten, `backupNote()` warnt ab 85 %. `persistStorage()` bittet beim Start um dauerhaften Speicher (`ui.persist`: wahr, falsch oder unbekannt). Scheitert `save()`, bleibt ein Hinweis mit „Backup speichern“ stehen (`ui.saveFail`); das Backup kommt aus dem Speicher der Seite.
- Sperre: Passkey-ID in localStorage `chrisos.lock`. „Kein Zugriff mehr?“ löscht `haltung.v1`, `haltung.wetter` und die Foto-Datenbank.
- `migrate()` in `app.js` hebt ältere Stände an (1.x, 2, 3, 4) und füllt nur Leeres.

## Datenschutz

- Nicht ins Repository: `seed.json`, `src/seed.js` (enthält persönliche Angaben), `uploads/`, `alt/`, Backups, Fotos und persönliche Builds.
- Die Testdaten in `tests/fixtures/` sind erfunden (Person, Orte, Ärzte, Diagnose, Marken); die alten Builds dort sind entsprechend bereinigt.
- Online geht nur der öffentliche Web-Build ohne persönliche Daten und ohne Kommentare (`dist/web/`). Die Daten kommen per Backup aufs Gerät, direkt per Kabel oder Quick Share. Keine Tracker, `noindex` für Suchmaschinen.
- Sätze über den Nutzer entstehen aus seinen Daten (Kleiderschrank, Einstellungen, Gesundheitsprofil), nicht aus festem Text im Code.

## Regeln für Inhalte

- Oberfläche auf Deutsch, Satzanfang groß, aktive Verben, keine Pfeile in Texten, keine Mittelpunkte als Trenner, keine Großbuchstaben-Labels.
- Gesundheit: keine Diagnosen, keine Dosis-Empfehlungen („Dosis wie verordnet“), Hinweis „Die Hinweise ersetzen keine ärztliche Beratung“, bei Warnzeichen 116 117 und 112.

## Oberfläche (2.35)

- Je Seite eine Hauptsache, oben und ohne Rahmen (`.hero`), höchstens ein gefüllter Knopf. Alles Weitere sind Zeilen (`.rows`): `more(Schlüssel, Titel, Stand, Inhalt)` in `app.js` zeigt Titel und Stand in zwei, drei Wörtern, der Inhalt entsteht erst beim Aufklappen. Trennlinien statt Karten, keine Absätze, die die App erklären, keine Zahlen im Menü.
- Heute (`src/ui-today.js`): `tdRows(d)` sammelt, was ansteht, mit einem Gewicht, höchstens fünf Punkte sind zu sehen (`TD_MAX`), der Rest steht hinter „n weitere“. `tdRow({ id, lead, name, sub, act, more, body })` ist eine Zeile, `tdDone(d)` das Erledigte samt Weg zurück. Was eine offene Praxis braucht, wartet abends. Der Rest der Seite steht seit 2.36 fest, siehe „Startseite“.
- Bereiche: `AREAS`, `areaOn(k)`, `AREA_OF` (Adressen). Ein ausgeschalteter Bereich verschwindet aus Menüseiten, Heute, Check-in und Bericht, seine Adresse führt auf die Hauptseite des Menüpunkts.
- Lange Listen zeigen den Anfang, `listAll` den Rest. Das laufende Training, Timer, Dialoge und der Raum behalten ihre Karten.
- Messen: `python3 tests/dichte.py`; Budget als Prüfung in `tests/v235.py` und `tests/v238.py`, dort auch: keine Seite höher als zwei Bildschirme.

## Seiten und Adressen (2.38)

- Menü: `heute`, `training`, `koerper`, `outfit`, unten am Handy, links am PC. Die Einstellungen (`#/einstellungen`) öffnet das Zeichen oben rechts auf Heute; dort bleibt Heute markiert.
- Jede Hauptseite zeigt ihre Hauptsache und darunter Zeilen: `goRow(Adresse, Titel, Stand)` führt auf eine Unterseite, `more(…)` klappt auf. Eine Unterseite baut `sheet(UP.koerper, Titel, Inhalt)`: oben der Weg zurück, dann der Titel. `tabs` gibt es nur noch im Schrank (Teile, Looks).
- Unterseiten: `training/` zuhause (Dehnen), verlauf, trainer (Pläne und Trainer); `koerper/` verlauf, tag (Tageseintrag), essen, pflege, arzt, experimente; `outfit/` schrank, looks, reisen, analyse, inspiration, einkauf; `einstellungen/` erinnerungen, bereiche, ich, aufkleber, google, daten, app; seit 2.40 dazu `heute/morgen`, `koerper/welle` und `tipp/<Nummer>` für Aufkleber.
- Alte Adressen: `MOVED` in `app.js` nennt zu jeder Adresse von vor 2.38 die neue. `landing()` ersetzt sie beim Zeichnen ohne Schritt im Verlauf des Browsers; so funktionieren Nachrichten, Kalendereinträge und Lesezeichen von früher weiter. Ein dritter Teil öffnet eine Zeile: `#/koerper/arzt/medikamente`. Wer eine Seite umzieht, trägt die alte Adresse dort ein.
- Alles hat einen Ort: feste Angaben zur Gesundheit nur unter Einstellungen, Über mich; die Tabelle aller Check-ins unter Einstellungen, Daten; Erholung und die Liste der Pläne unter Pläne und Trainer.
- „Aufgefallen“ im Verlauf (`Health.noticed`): höchstens drei Sätze, der deutlichste zuerst, keine zwei über dasselbe. Sie sagen, was nebeneinander steht, nie warum; darunter steht „Das sind Hinweise, keine Beweise“.

## Startseite (2.36)

- Reihenfolge in `viewHeute`: Datum, das Feld „Eintragen oder fragen“, Wetter, Hinweise, Figur, kurze Abfrage, was ansteht, die drei Trainings, Erledigtes. Läuft ein Training oder ein Timer, stehen die Trainings oben; ab 18 Uhr steht unten, was morgen ansteht, und führt auf die Seite „Morgen“.
- Wetter (`tdWeather`, `src/weather.js`): Der Zwischenspeicher `haltung.wetter` trägt eine Formatnummer (`WX_V`); ein Stand im alten Format wird neu geladen. „Jetzt“ ist der gemessene Wert, solange er jünger als 75 Minuten ist, sonst die Vorhersage für diese Stunde. Die Regenwahrscheinlichkeit einer Stunde gilt bei Open-Meteo für die Stunde davor, deshalb beginnt ein Regenfenster eine Stunde früher. An Bürotagen stehen Wohnort und Büro nebeneinander, abends eine Zeile für jetzt und darunter morgen.
- Ortssuche (`Weather.search`): Die Geocoding-Schnittstelle kennt nur den Namen des Orts. Findet der ganze Text nichts, sucht die App Wort für Wort und filtert mit den übrigen Wörtern nach Gemeinde, Kreis, Land. Bei gleichen Namen stehen Gemeinde, Kreis und Entfernung zum Wohnort dabei. Ortsnamen stehen nur in den Einstellungen des Geräts, nie im Code.
- Kurze Abfrage (`tdCheck`): Schlaf in halben Stunden, Schlafqualität, Energie, Stress, Atem, Befinden, immer sichtbar und änderbar. Vor 11 Uhr gelten Energie, Stress und Befinden für gestern. „Spürst du was?“ klappt die Beschwerden auf.
- Trainings (`tdTrain`, `trRow`, `trStretch`): Zeilen für das Fitnessstudio (Plan, der an der Reihe ist), das Training zuhause (`Gym.homeNext`: erholte Muskeln zuerst, dann am längsten her) und Dehnen, auf Heute und oben unter Training.
- Große Figur (`figZoom` in `src/ui-figure.js`): `dialog.figz`. Ein Teil antippen öffnet seine Fotos und Details, bei Teilen aus der Liste eine Lese-Ansicht mit „Bearbeiten“.
- Sperre: `#lock` ist ein `<dialog>` mit `showModal()`, damit sie auch über offenen Fenstern liegt und sich entsperren lässt.

## Denkt voraus (2.40)

- Art des Tages (`Engine.dayType`): die Woche aus den Einstellungen, ein einzelner Tag kann anders sein (`settings.days[Datum]`, ein halbes Jahr lang), Feiertage sind frei. Dazu zählen die neun bundesweiten und die, die in der ganzen Region des Wohnorts gelten (`settings.home.reg`, aus den Koordinaten); `settings.holidays: false` schaltet sie ab. Alles, was nach Büro oder Homeoffice fragt, geht darüber.
- „Morgen“ (`#/heute/morgen`): Abfahrt (`settings.way = { go, by }`), Glätte, Scheiben kratzen nur für ein Auto, das draußen steht, Outfit, Tasche (Essen aus dem Wochenplan, Sporttasche nach Trainingstagen oder Gewohnheit, Schirm, wenn es auf dem Weg regnet, eigene Dinge aus `settings.bag`), was abends vorzubereiten ist, Termine. „Liegt alles bereit“ steht in `ready[Datum]`. Vor vier Uhr gilt der Tag, der gleich beginnt.
- Die Nachricht: `aheadNext()` legt vier Tage in den Plan, der Service Worker holt beim Klingeln das Wetter für beide Orte (höchstens sechs Sekunden), ohne Netz gilt der letzte Stand aus der App (`last`). Nie eine eigene Uhrzeit: Es braucht eine tägliche Erinnerung ab 17 Uhr. Ist sie schon abgehakt, kommt der Ausblick stumm allein. Der Server erfährt davon nichts.
- Erkältungswelle: `GrippeWeb_Daten_des_Wochenberichts.tsv` (CC BY 4.0), donnerstags neu, direkt von GitHub (`connect-src` in `vercel.json`). Nur lesen, es geht nichts hinaus. Gespeichert werden die Wochen der letzten Winter (`localStorage chrisos.welle`, nicht im Backup). Die Stufe vergleicht die Woche mit allen kalten Wochen der Winter davor (oberstes Zehntel, oberes Drittel, unteres Drittel). Auf Heute steht eine Zeile ab „hoch“, bis die Seite gelesen ist. Die Frühwarnung rechnet davon unabhängig.
- Zeit zum Rausgehen (`Weather.outside`): zusammenhängende Viertelstunden, die sich vom Rest des Tages abheben (Sonne, trocken, im Sommer kühl), im Homeoffice 11:00 bis 15:30, an freien Tagen 8:00 bis 20:30. Hebt sich nichts ab, steht nichts da.

## Eine Zeile (2.40, `src/line.js`)

- `Line.read(Text, X)` zerlegt den Text an Kommas, „und“ und Zeilen und liefert `parts` (Einträge mit Tag, Tageszeit, Wert und den Worten für die Vorschau), `rest` (nicht erkannt, je Stück eine Zeile; `note` nennt dazu das ganze Stück), `skip` (bekannt, zählt nicht), `ask` (Antwort), `page` (Seite beim Namen) oder `help` (Beispiele zeigen). Stücke in `X.notes` werden Notizen. Feste Regeln, keine KI.
- Reihenfolge je Stück: Termin, Art des Tages, Skalen, Beschwerden, Gewicht, Temperatur, Laufen und Dehnen, Erinnerungen und Medikamente, Einflüsse, Maßnahmen, Kleidung, Pflege; was übrig bleibt, geht an `Food.parse`. Beschwerden ohne eigenen Namen in der App heißen wie eingetippt (`c:Zahnschmerzen`, wie „Andere“ im Tageseintrag). Fehlt noch etwas („Stress“, „Knie tut weh“, „erkältet“), trägt der Teil `ask` und Wörter zum Antippen (`pick`). Neue Regeln dürfen kein Lebensmittel abfangen, das prüft `line_test.js` mit jedem Namen der Tabelle.
- `LINE_DO` in `ui-line.js` führt jeden Eintrag aus und gibt seinen Rückweg zurück. Eine neue Art braucht beides und einen Fall in `tests/v240.py` (`eintragen`), der den Zustand vorher und nach „Rückgängig“ vergleicht.
- Was nur die App weiß (Namen eines Outfits, Wetter in Worten), kommt über `X` hinein, so läuft die Logik ohne Browser. Am PC öffnet der Schrägstrich das Feld von jeder Seite.

## Aufkleber (2.40, `src/ui-tags.js`)

- Die Zeile „Aufkleber“ steht in den Einstellungen nur, wenn das Gerät NFC beschreiben kann oder es schon Aufkleber gibt.
- Auf dem NFC-Aufkleber steht nur `#/tipp/<zwölf zufällige Zeichen>`. Was er tut, steht in `tags` auf dem Gerät (`line` mit Worten für die Zeile, `care`, `gym`, `home`, `stretch`, `page`). Unbekannte Nummern lassen sich belegen, ohne den Aufkleber neu zu beschreiben.
- `tagRun` läuft beim Zeichnen, ersetzt die Adresse sofort durch `#/tipp` und zählt denselben Aufkleber innerhalb von acht Sekunden einmal. Was schon eingetragen ist (Vitamine, Medikamente), wird nicht doppelt gezählt.
- Mit Sperre läuft er ohne Fingerabdruck im eingeschränkten Modus (`keepOpen`, `Lock.pass()`) und zeigt nur, was auf ihm steht. Eine Seite öffnen darf er so nicht.
- Beschreiben mit Web NFC (`NDEFReader`, nur Chrome auf Android). Ab Android 16 behandelt das System die Adresse wie einen normalen Link, dann geht die installierte App auf, davor ein Tab in Chrome (laut Dokumentation, am Gerät noch nicht geprüft).
- Zwei Fenster, ein Speicher: `save()` schreibt eine Marke (`chrisos.rev`). Findet ein Fenster eine fremde, übernimmt es zuerst den gespeicherten Stand (`catchUp`): beim Ereignis `storage`, beim Zurückkommen und vor jedem Tipp.

## Figur zum Drehen (2.37, `src/3d/`)

Ohne fremde Bibliothek, ohne Dienst, ohne Netz. Maße wie in `src/figure.js`: 185 cm, eine Einheit ist ein Zentimeter, Höhen über dem Boden (dort von oben: 194 − y).

- `form.js` (`Form3D`): Körper und Schnitte als Felder (Abstand zur Oberfläche), daraus Netze (`surface`, `relax`), Schneiden entlang einer Kante oder Naht (`cut`), vorgezeichnete Falten (`crease`), kleine Stoffsimulation (`drape`: Fäden, Biegung, Schwerkraft, Anstoßen an Körper und Lage darunter).
- `schnitt.js` (`Schnitt3D`): Stoffbahn mit Dicke und runder Kante (`cloth`), Nahtkarte (`sheet`), Taschen und Knöpfe auf gefaltetem Stoff (`follow`), Sohle, Hand.
- `foto.js` (`Foto3D`): liest einen Freisteller (`read`: Kanten je Seite und Zeile), nimmt das Licht heraus (`light`), findet Rapport und ruhige Stelle (`weave`) und bemalt den Stoff (`paint`): vorn und Ärmel das Foto, Rücken, Seiten und Kragen derselbe Stoff. Ohne Foto Karo, Streifen, Punkte, Rippe (`pattern`).
- `oben.js`, `unten.js`, `dazu.js`: Baukasten für alle Arten. `ART` nennt je Rolle Saum, Ärmel, Ausschnitt, Kragen, Taschen, Stoff. Der Halsausschnitt ist eine Linie (`rimOf`), auf der Loch, Bündchen und Kragen sitzen.
- `figur.js` (`Figur3D`): macht aus `Figure.spec` Lagen (`plan`), unabhängige Aufträge (`jobs`) und das fertige Paket (`finish`). **`FASSUNG` hochzählen, sobald sich etwas Sichtbares ändert** (auch an den Stoffkacheln `tile`), sonst zeigt die App gemerkte Figuren im alten Schnitt.
- `bild.js` (`Bild3D`): Zeichner mit WebGL 2: Licht, weicher Schatten, Webstrukturen, Verdeckung je Punkt, `pick` für das Teil unter dem Finger. Gezeichnet wird nur bei Bewegung.
- `buehne.js` (`Buehne3D`): verteilt die Aufträge auf bis zu drei Worker (dieselbe Datei), merkt sich die letzten fünf Figuren (IndexedDB `chrisos-figur`, je 2 bis 7 MB, Stoffkacheln einmal für alle, nicht im Backup, gelöscht mit den Fotos) und bedient Finger, Maus und Tasten. Ohne Worker rechnet die Seite selbst, ohne WebGL 2 bleibt die flache Figur.
- Einbau in `src/ui-figure.js` (`f3Show`, `f3End`, `f3Forget`). `figur3d.js` steht im Service Worker unter `SHELL` und ist damit offline da. Im Test-Build und in der PC-Datei steckt der Code als Text in der Seite (`#figur3d-js`).
- Ansehen beim Ändern: `python3 dev/figur-3d/werkbank.py bild.png sakko foto-offen --winkel -25,155`. Outfits in `outfits.py`, erfundene Fotos in `foto.py`. Echte Fotos kommen nie ins Repository.

## Schrank (2.39, `src/ui-ward.js`)

- `viewPieces`: ein Fach je Zeile (`SHELVES`), rechts drei Bilder, am PC neun (fünfter Wert von `more`); aufgeklappt `pieceGrid`, ab 16 Teilen erst zwölf. `wardLists()` verteilt alles aus `S.wardrobe.items`: im Schrank, Wünsche, aussortiert, ruhende bisherige Liste, in der Wäsche, zu klären (Anprobieren, Aussortieren?, Foto fehlt, Angaben fehlen, ähnliche Marken). Teile mit und ohne Foto stehen in denselben Fächern; antippen öffnet `pieceOpen`, bei fehlenden Angaben das Formular.
- `viewLooks`: Büro, Freizeit, Alle oder Gemerkt; vorgewählt nach dem Wochentag. Ohne Sammlung zeigt `CL.filter`, was ohne Kauf und Anprobe tragbar ist; `CL.ranked` ordnet nach Temperatur des Tages, Rang der Beratung und Gruppe. Vier Bilder (am PC zwölf), „Weitere zeigen“ bringt zwölf mehr. Filter und Suche stehen hinter den Zeichen oben rechts, was gefiltert ist, in einer Zeile. Mit Freistellern trägt die Figur jeden Look.
- `viewOwn`: die Outfits der bisherigen Liste und gemochte Kombinationen, ohne fotografierten Schrank die ganze Seite, sonst die Zeile „Meine Outfits“ (`lk-own`, dorthin führt auch `#/outfit/listen`).
- `viewAnalysis`: Farben, „Was sich lohnt“ (Wunschliste nach zusätzlichen guten Kombinationen), „Selten getragen“ erst ab 15 Tagen mit Einträgen. Ideen für Neues stehen nur unter Inspiration.
- Dialoge: `dlgFold` ist eine Zeile zum Aufklappen, `dlgAgain` zeichnet einen Dialog neu und lässt dieselben Zeilen offen.

## Fotografierter Kleiderschrank (2.27)
- Unter Outfit, Schrank: Teile und Looks; die Kaufideen dahinter, wenn der Bereich an ist. Logik in `src/closet.js` (ohne Oberfläche, Node-testbar), Dialoge und Einlesen in `src/ui-closet.js`.
- Die Daten kommen als ZIP (Paketformat 1.0.0 mit `daten/*.json` und `fotos/`) direkt in der App auf das Gerät. Im Repository liegt davon nichts; die Tests nutzen den erfundenen Kleiderschrank aus `tests/closet_fixture.js`.
- Einlesen: Outfit, Schrank, „Einlesen“. Wiederholen, zurücknehmen und exportieren: Outfit, Schrank, „Fotos und Import“, „Import und Export“.
- Speicherort: IndexedDB `haltung-fotos` mit den Schlüsseln `ks:paket` und `ks:<Foto>` (Paket), `ku:` (eigene Fotos), `kh:` (schärfere Fotos aus den Originalarchiven, nicht im Backup), `kv:` (Kopien zum Zurücknehmen). Eigene Einträge stehen getrennt in `S.closet`, deshalb überschreibt ein zweiter Import nichts.
- Tests: `node tests/closet_test.js`, `python3 tests/v227.py`.

## Dehnen und Mobilität (2.32, Check und Aufwärmen seit 2.33)
- `src/mob.js` (`window.Mob`, ohne Oberfläche, Node-testbar): sieben Zonen, 47 Übungen, Kraftsätze in tiefer Dehnung je Zone (`Gym.longOf`), gehaltene Minuten je Seite in sieben Tagen, zwei Schwerpunkte für sechs Wochen, Einheiten nach Art und Minuten (`build`), Zeit zum Umlagern (`steps`), Eintrag (`entry`), Begründung (`reason`).
- `src/pose.js` (`window.Pose`): je Übung eine Funktion von 0 (Ausgangsstellung) bis 1 (Endstellung) aus Gelenkpunkten; `svg(id, q, { flip })`, `at(id, Sekunden, Phase)` für die Bewegung. Kein Bild, keine Bibliothek, läuft offline.
- `src/ui-mob.js`: Zeile „Dehnen und Mobilität“ auf Heute und unter Training, Timer mit Figur und Ansage, Einheit zusammenstellen, Minuten je Zone, Schwerpunkte, alle Übungen.
- Ansage über die Sprachausgabe des Geräts (`speechSynthesis`), nur mit Stimmen, die auf dem Gerät liegen (`localService`). Im Büro stumm, außer eingeschaltet.
- Daten: `mob` mit `focus`, `level`, `last`, `out`, `prefs` und `active` (laufende Einheit, übersteht Neuladen). Einträge in `training.routineLog` mit `date`, `id` (`dehnen`, `haltung`, `buero`), `kind`, `min`, dazu `z` (Sekunden je Zone, links und rechts), `k` (Sekunden Kräftigen) und `feel`.
- Beweglichkeits-Check (2.33, `#/training/check`): sieben Fragen mit je drei Bildern (`TESTS` in `mob.js`, Figuren `c_<Zone>` in `pose.js` mit `lv` 0 bis 2). `saveCheck` wählt nur die Schwerpunkte, eine eigene Wahl bleibt; `checkDue` nach sechs Wochen, `changes` meldet nur ganze Stufen. Daten: `mob.checks` (`{ date, a: { Zone: [links, rechts] oder [beide] } }`), `mob.draft` (angefangener Check), `mob.later` („Später“, zwei Wochen Ruhe).
- Aufwärmen (2.33): `Mob.warmup(S, Übungen, { day, min })` stellt dynamische Übungen passend zu den Muskeln und Bewegungen des Trainings zusammen (`READY`, `MOVES`), im laufenden Training fest in `active.wu`. Der Timer läuft als `mob.active` mit `art: 'warm'`, hakt danach im Training ab und schreibt keinen Eintrag. Der leichte Aufwärmsatz kommt aus `Gym.warmSet`.
- Enge Zone und zu wenig Kraft über die volle Länge: Vorschlag im Trainer aus `Gym.tips` mit `ctx.tight` (`Mob.tight`), Art `long`.
- Tests: `node tests/mob_test.js`, `node tests/gym_test.js`, `python3 tests/v232.py` (Uhr, Stimmen und Bildschirmsperre nachgestellt), `python3 tests/v233.py` (Check, Aufwärmen, Trainer, Rückblick; einzelne Teile mit Namen, z. B. `python3 tests/v233.py check`).

## Erinnerungen als Push (2.34, Medikamente und Termine seit 2.35, Abhaken seit 2.36.1)
- Täglich zu festen Zeiten mit eigenem Text; dazu, nur wenn etwas fällig ist, ein Hinweis auf die Pflege, der zusammen mit einer dieser Zeiten kommt. Einschalten auf Heute (Zeile, nur am Hauptgerät) oder unter Einstellungen, Erinnerungen.
- Jede Nachricht trägt einen Knopf: „Eingenommen“ bei Nahrungsergänzung und Medikamenten (`verb` in `remind.js` erkennt sie am Text), sonst „Erledigt“. Er hakt ab, ohne die App zu öffnen (`inbox`). Antippen öffnet Heute und hebt genau diese Zeile zwei Minuten lang hervor (`show`, `rmShow` in `ui-remind.js`), dort steht derselbe Knopf in Worten. Abgehakt oder ausgelassen steht 35 Tage in `remind.done[Datum][id]` (Zeitpunkt oder 0); Zeilen dafür gibt es nur auf dem Gerät, auf dem die Erinnerungen eingeschaltet sind.
- Medikamente klingeln zu ihrer Uhrzeit („Eingenommen“ trägt die Einnahme ein), Arzttermine am Vorabend mit der letzten täglichen Erinnerung (`apptTime`: ab 17 Uhr, sonst 20:00). Nie eine Dosis, nie der Grund des Termins; ohne `remind.names` heißt es nur „Medikament“ und „Arzttermin“.
- `times(Plan, jetzt)` nennt dem Server nur Uhrzeiten, zu denen beim nächsten Mal etwas ansteht. Nach jeder Nachricht rechnet der Service Worker neu und meldet Änderungen selbst (`rmTimes` in `sw.js`), so beginnt und endet eine Einnahme auch bei geschlossener App. Der Server nimmt höchstens 16 Uhrzeiten je Gerät (`MAX_TIMES`).
- `src/remind.js` (`window.Remind`, Node-testbar, steckt auch im Service Worker): Vorschlag, Zeiten, Plan, Text einer Nachricht (`compose`), Abhaken (`settle`), kleiner Speicher für App und Service Worker (`kv`, IndexedDB `chrisos-push`: `plan`, `inbox`, `last`, `test`, `dev`). `src/ui-remind.js`: Schlüsselpaar auf dem Gerät, Anmelden, Testnachricht, Ändern, Ausschalten.
- Daten: `remind` mit `list` (`{ id, t, text }`), `care` (`{ on, t }`), `meds` und `appt` (`{ on }`), `names` und `key` (Schlüssel des Besitzers, reist im Backup mit). Je Gerät `chrisos.push` in localStorage (nicht im Backup).
- `server/` wird beim Bauen nach `dist/web/api/` kopiert: `push.mjs` (anmelden, testen, abmelden), `push-send.mjs` (ruft nur Vercel Queues auf), `_core.mjs` (Logik ohne Netz). Keine Datenbank und kein Geheimnis: Jede Uhrzeit ist ein Vercel Schedule im Namensraum `push`, der Zustelladresse und Schlüsselpaar des Geräts mitführt. Die Nachricht ist leer, den Text setzt das Gerät ein.
- Im Hobby-Tarif startet Vercel bis zu 15 Minuten zu spät. Der Zeitplan liegt deshalb 15 Minuten früher (`LEAD`), die Funktion kommt kurz vorher wieder und wartet auf die Minute.
- Wer sich zuerst anmeldet, dem gehören die Erinnerungen; weitere Geräte brauchen denselben Schlüssel. Ist der Platz fremd belegt oder der Schlüssel verloren: `NS` in `_core.mjs` umbenennen und veröffentlichen, danach neu einschalten.
- Nachsehen: Ein Aufruf von `/api/push` schreibt den Stand ins Laufzeitprotokoll des Projekts („push stand 2 Zeiten 1 Geräte“), jede Zustellung „push erinnerung 06:00 201 0 s“ (Antwort des Push-Dienstes, Abweichung). Die Antwort selbst verrät nichts.
- Pakete installiert Vercel beim Veröffentlichen (`server/package.json`, `package-lock.json`). Erneuern: `cd server && npm install @vercel/queue@latest @vercel/schedules@latest`, dann bauen und testen.
