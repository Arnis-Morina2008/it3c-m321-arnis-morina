# Spezifikation Chat-Oberfläche

> **Umsetzungsplan:** [`docs/plan-chat-oberflaeche.md`](plan-chat-oberflaeche.md)
> **Vorgänger:** [`docs/spec-live-zustellung.md`](spec-live-zustellung.md) (Senden, Stream, Nachhol-Puffer)
> **Architektur:** [`../PLANUNG.md`](../PLANUNG.md), Abschnitte 2.2, 3.1 und 5

## 1 Zweck und Abgrenzung

Eine Web-App unter `http://localhost:8080`. Man tippt einen Namen ein, betritt einen Raum,
liest den Verlauf, schreibt Nachrichten und sieht live, was die anderen schreiben.

**Nicht dabei:** Keycloak und Login, Räume anlegen, Mitglieder einladen, JavaFX-Client, Extras
(Kapitel 6). Ohne Login ist der Name nur eine Behauptung: Jeder kann sich «Anna» nennen. Das
ist für diesen Auftrag so vorgesehen und fällt weg, sobald Keycloak dazukommt.

**Abweichungen von `PLANUNG.md`:**

| Dort geplant | Hier gebaut | Grund |
|---|---|---|
| `web-gateway` mit Spring Boot | `gateway` mit nginx (so steht es auch im README) | Ohne Login bleiben zwei Aufgaben: Dateien ausliefern und Aufrufe weiterreichen. Dafür braucht es kein eigenes Programm. |
| WebSocket zum Browser | Server-Sent Events | Der Stream aus Bewertung 2 ist SSE. Das Gateway reicht ihn unverändert durch. |
| Token-Prüfung am Gateway | keine | Login ist nicht Teil des Auftrags. |

## 2 Technologie

Die Oberfläche ist mit React 19 und TypeScript gebaut, weil `PLANUNG.md` 2.2 das vorgibt und
React jeden Text von selbst als Text einsetzt, nicht als HTML (S6). Vite übersetzt sie im
Dockerfile zu fertigen Dateien, darum braucht der Rechner weder `npm` noch Java. Ausgeliefert
werden diese Dateien vom `gateway` selbst und nicht von einem eigenen `web-ui`-Container, weil
ein zweiter Webserver nur dieselben Dateien ein zweites Mal weiterreichen würde.

## 3 Vertrag

Alle Pfade gelten am `gateway`, also unter `http://localhost:8080`. Der `gateway` ändert die
Pfade nicht: `/messages` und `/stream` heissen am `chat-service` genauso.

| Aufruf | Pfad am `gateway` | Anfrage | Antwort | Fehler |
|---|---|---|---|---|
| Seite laden | `GET /`, `GET /assets/*` | – | `200`, HTML, CSS, JavaScript (liefert der `gateway` selbst) | `404` unbekannte Datei |
| Verlauf lesen **(neu)** | `GET /messages?roomId=<uuid>` | – | `200`, JSON-Array mit höchstens 50 Nachrichten, älteste zuerst; leerer Raum: `[]` | `400` `roomId` fehlt oder ist keine UUID · `503` Datenbank nicht erreichbar · `502`/`504` `chat-service` nicht erreichbar |
| Nachricht senden | `POST /messages` | JSON `{roomId, senderId, senderName, content}` | `202`, JSON `{id, sentAt}` | `400` Feld fehlt oder leer · `413` grösser als 1 MB · `503` RabbitMQ nicht erreichbar · `502`/`504` `chat-service` nicht erreichbar |
| Live-Stream öffnen | `GET /stream?roomId=<uuid>` | nach einem Abbruch Header `Last-Event-ID` (setzt der Browser) | `200`, `text/event-stream`; pro Nachricht `id:` und `data:` mit dem JSON | `400` `roomId` ungültig · `502`/`504` `chat-service` nicht erreichbar |

Eine Nachricht sieht im Verlauf und im Stream gleich aus:

```json
{
  "id": "6e59eeb3-15c1-461f-8b53-83791524eac9",
  "roomId": "3f2b1c4e-0000-0000-0000-000000000001",
  "senderId": "0b0f0c9e-5c1e-4b52-9a58-0f4f4f0b8a11",
  "senderName": "Anna",
  "content": "Hallo",
  "sentAt": "2026-12-18T21:13:15.123456Z"
}
```

`sentAt` kann sich zwischen Stream und Verlauf in den letzten Stellen unterscheiden: Java misst
auf Nanosekunden genau, PostgreSQL speichert Mikrosekunden. Darum vergleicht die Seite
Nachrichten nur über die `id`, nie über die Zeit.

### 3.1 Wie der Browser den chat-service erreicht

```text
Browser ──localhost:8080──► gateway (nginx) ──chat-net──► chat-service:8080
                              │
                              └─ /, /assets/*: eigene Dateien
```

- **Weg:** Der Browser kennt nur `localhost:8080`. Der `gateway` hängt im selben Docker-Netz wie
  der `chat-service` und ruft ihn dort unter seinem Dienstnamen auf. Der `chat-service` braucht
  dafür keinen veröffentlichten Port.
- **Kein CORS:** Der Browser vergleicht Protokoll, Host und Port der Seite mit denen des Aufrufs.
  Seite und Aufrufe kommen beide von `http://localhost:8080`, das ist dieselbe Herkunft (Origin).
  CORS braucht es nur zwischen verschiedenen Herkünften, zum Beispiel wenn die Seite von Port 5173
  käme und den `chat-service` auf Port 8080 riefe.
- **Port nur lokal:** Der Port wird als `127.0.0.1:8080:80` veröffentlicht. Solange es keinen
  Login gibt, soll niemand aus dem Schulnetz mitlesen können.

**Warum ein Live-Stream hinter einem Proxy hängen bleiben kann:**

| Ursache | Folge | Einstellung in nginx |
|---|---|---|
| nginx sammelt Antworten, bis ein Puffer voll ist. Das passiert mit seinen Vorgabewerten: Puffern an **und** HTTP/1.0 zum Dienst | Nachrichten kommen verspätet und im Schwall, nicht einmal `:connected` kommt durch | `proxy_buffering off` für `/stream` und `proxy_http_version 1.1` mit leerem `Connection`-Header |
| nginx trennt, wenn vom Dienst lange nichts kommt | Der Stream bricht in stillen Räumen ab | `proxy_read_timeout 60s`; der `chat-service` schickt alle 15 s ein Lebenszeichen, die Grenze greift also nur, wenn er wirklich hängt |
| nginx löst den Namen `chat-service` nur beim Start auf | Nach einem Neustart mit neuer Adresse geht nichts mehr; ist der Dienst beim Start weg, startet nginx gar nicht | Docker-DNS als `resolver` mit 5 s Gültigkeit, Ziel als Variable |

Gemessen am 18. Dezember 2026 mit nginx 1.28, je eine Nachricht durch den Proxy:

| | HTTP/1.0 (Vorgabe) | HTTP/1.1 |
|---|---|---|
| `proxy_buffering on` (Vorgabe) | **kommt nicht an** (5 s gewartet) | nach 0,03 s |
| `proxy_buffering off` | nach 0,03 s | nach 0,03 s |

Eine der beiden Einstellungen würde also reichen. Gesetzt sind beide: `proxy_buffering off` sagt
ausdrücklich, was gemeint ist, und hängt nicht davon ab, wie der Dienst seine Antwort verpackt.

### 3.2 Was am Backend neu ist und warum

Geändert wird nur der `chat-service`, und nur an einer Stelle: **`GET /messages?roomId=`**.

- **Warum nötig:** Bisher gibt es keinen Weg, den Verlauf zu lesen. Ohne ihn ist S2 nicht
  möglich und S5 auch nicht: Der Nachhol-Puffer liegt im Speicher und ist nach
  `docker compose restart chat-service` leer.
- **Warum im `chat-service`:** `PLANUNG.md` 3.1 zeichnet den Lesezugriff dort ein. Der
  `batch-writer` bleibt der einzige Schreiber, der `chat-service` macht nur `SELECT`.
- **50 Nachrichten:** So steht es in `PLANUNG.md` 3.7, und der Index `(room_id, sent_at DESC)`
  passt genau dazu. Gelesen werden die neusten 50, zurückgegeben in umgekehrter Reihenfolge.
- **Postgres darf fehlen:** Senden und Live-Stream brauchen die Datenbank weiterhin nicht. Der
  `chat-service` startet auch ohne sie und wartet in `docker-compose.yml` nicht auf sie. Nur der
  Verlauf antwortet dann nach höchstens 2 s mit `503`.
- **Keine neuen Variablen:** Der `chat-service` bekommt die Postgres-Werte, die in
  `.env.example` schon stehen.

**Räume** stehen als feste Liste in der Oberfläche: «General» mit der ID aus `postgres/init.sql`,
dazu «Projekt» und «Pause». Räume anlegen ist nicht Teil des Auftrags, die Liste ändert sich also
nie. Ein eigener Endpunkt würde nur eine Konstante ausliefern und den Raumwechsel von Postgres
abhängig machen. Preis: Kommt später das Anlegen von Räumen dazu, muss die Liste aus der Tabelle
`room` kommen. Nachrichten für «Projekt» und «Pause» werden trotzdem gespeichert, weil
`message.room_id` bewusst keinen Fremdschlüssel hat (`spec-batch-writer.md` 3.2).

## 4 Bildschirme

### 4.1 Anmeldung

```text
┌──────────────────────────────────────────┐
│                                          │
│   Chat                                   │
│                                          │
│   Dein Name                              │
│   ┌──────────────────────────────────┐   │
│   │ Anna                             │   │
│   └──────────────────────────────────┘   │
│   [ Weiter ]                             │
│                                          │
└──────────────────────────────────────────┘
```

- Der Name hat 1 bis 50 Zeichen, Leerzeichen am Rand fallen weg. Solange er leer ist, lässt sich
  der Knopf nicht drücken. Die Grenze schützt die Datenbank: `sender_name` fasst 255 Zeichen, ein
  längerer Name würde die Nachricht in die Dead-Letter-Queue schicken.
- Beim Klick erzeugt die Seite eine zufällige Absender-ID (UUID) und merkt sich beides im
  `sessionStorage`. Der gilt pro Browser-Tab: Zwei Fenster sind zwei Personen, ein Neuladen
  behält den Namen.

### 4.2 Chat

```text
┌───────────────┬──────────────────────────────────────────┐
│ Räume         │ General                                  │
│               ├──────────────────────────────────────────┤
│ ▌General      │ ! Verbindung unterbrochen. Neuer Versuch…│  nur bei Abbruch
│  Projekt      │                                          │
│  Pause        │  Ben  14:02                              │
│               │  ┌───────────────┐                       │  fremd: links, hell
│               │  │ Hallo Anna    │                       │
│               │  └───────────────┘                       │
│               │                         Du  14:03        │
│               │                ┌───────────────────────┐ │  eigen: rechts, farbig
│               │                │ Hoi Ben, alles klar?  │ │
│               │                └───────────────────────┘ │
│               ├──────────────────────────────────────────┤
│ Anna          │ Nachricht nicht gesendet. …              │  nur bei Fehler
│ Name ändern   │ ┌───────────────────────────┐ [ Senden ] │
└───────────────┴─┴───────────────────────────┴────────────┘
```

- Nach der Anmeldung ist noch kein Raum gewählt; rechts steht «Wähle einen Raum, um mitzureden.»
- Enter sendet, Umschalt+Enter macht eine neue Zeile.
- Die Liste springt bei neuen Nachrichten nach unten, aber nur, wenn man schon unten war. Wer
  gerade weiter oben liest, wird nicht weggerissen.
- Auf schmalen Fenstern stehen die Räume als Zeile über dem Chat.

## 5 Verhalten

### S1 Start

Nur der `gateway` hat in `docker-compose.yml` einen `ports:`-Eintrag. Er startet auch, wenn der
`chat-service` noch hochfährt (Namensauflösung erst beim Aufruf, 3.1). Die Seite erscheint dann
sofort und zeigt «Verbindung wird aufgebaut …», statt dass der Browser eine Fehlerseite zeigt.

Nach `docker compose up -d` dauert es noch etwa 9 s, bis das Senden klappt (gemessen im frischen
Klon): Der Healthcheck von RabbitMQ meldet «healthy», bevor Port 5672 offen ist. Wer in dieser Zeit
sendet, bekommt die Meldung aus S7 und verliert nichts. Ein strengerer Healthcheck wurde gemessen
und verworfen: Er beseitigt die Fehlversuche, aber bis zur ersten Nachricht dauert es insgesamt
länger (25 s statt 18 s).

### S2 Verlauf

Jede Nachricht zeigt Absender, Uhrzeit und Text. Sortiert wird nach `sentAt`, älteste oben, weil
mehrere `chat-service`-Instanzen keine Reihenfolge garantieren (`PLANUNG.md` 7, Punkt 3).
Nachrichten von heute zeigen nur die Uhrzeit, ältere auch das Datum; «20:44» allein wäre bei einer
Nachricht von letztem Monat irreführend. Lässt sich der Verlauf nicht laden, sagt die Seite das
und versucht es alle 3 s erneut.

### S3 Zwei Fenster

- **Eigene erkennen:** über die `senderId`, nicht über den Namen. Zwei Personen dürfen beide
  «Anna» heissen; ihre IDs sind zufällig und damit verschieden. Preis: Wer das Fenster schliesst
  und sich neu anmeldet, bekommt eine neue ID, und seine alten Nachrichten erscheinen links.
- **Wann die eigene erscheint:** sobald die `202`-Antwort da ist oder der Stream sie bringt, je
  nachdem, was zuerst kommt. So sieht man sie auch dann, wenn der eigene Stream gerade neu
  verbindet.
- **Genau einmal:** Alles, was hereinkommt (Antwort auf das Senden, Stream, Verlauf), läuft durch
  dieselbe Funktion `mergeMessages`. Sie fügt nur Nachrichten hinzu, deren `id` noch nicht in der
  Liste steht, und sortiert danach.

### S4 Raumwechsel

- Pro Raum gibt es eine eigene Chat-Komponente. Beim Wechsel baut React die alte ab und eine neue
  auf. Beim Abbau wird der alte Stream geschlossen, und mit der Komponente verschwinden ihre
  Nachrichten. Es gibt also keine gemeinsame Liste, in der sich zwei Räume mischen könnten.
- Kommt eine Antwort für den alten Raum erst nach dem Wechsel, wird sie verworfen: Beim Abbau
  werden laufende Verlaufs-Aufrufe und Wartezeiten beendet.
- Der Server filtert zusätzlich: Ein Stream liefert nur Nachrichten seines Raums (Bewertung 2).

### S5 Neuverbindung

**Erkennen:** `EventSource` meldet den Abbruch mit einem `error`-Ereignis. Die Seite zeigt sofort
«Verbindung unterbrochen. Neuer Versuch läuft …», bis der Stream wieder offen ist.

**Neu verbinden**, zwei Fälle:

1. **Die Leitung reisst ab.** Der Browser verbindet von selbst neu und schickt `Last-Event-ID`
   mit. Der `chat-service` liefert Verpasstes aus dem Nachhol-Puffer nach.
2. **Der `gateway` antwortet mit `502`**, weil der `chat-service` noch startet. Dann gibt
   `EventSource` endgültig auf (`readyState` ist `CLOSED`). Die Seite öffnet darum nach 2 s selbst
   einen neuen Stream und wiederholt das, bis es klappt. Beim Neustart tritt immer dieser Fall ein.

**Nichts verpassen:** Nach jedem Öffnen des Streams lädt die Seite den Verlauf, und zwar in dieser
Reihenfolge: **zuerst Stream, dann Verlauf**. Umgekehrt gäbe es eine Lücke für alles, was zwischen
dem Laden und dem Öffnen geschickt wird. Was doppelt kommt, fängt `mergeMessages` ab.

**Noch nicht in der Datenbank:** Der `batch-writer` schreibt alle 200 ms. Eine Nachricht, die kurz
vor der Neuverbindung gesendet wurde, kann im Verlauf noch fehlen und im Stream schon vorbei sein.
Darum lädt die Seite den Verlauf **3 s nach dem Öffnen ein zweites Mal**.

**Grenze:** Nach einem Neustart des `chat-service` holt die Seite höchstens die letzten 50
Nachrichten nach. Kommen während der Unterbrechung mehr als 50 in einem Raum dazu, bleibt eine
Lücke, bis man weiterblättern kann. Das gibt es hier nicht.

### S6 Fremder Text

- **Nie als HTML:** Käme der Text eines anderen Benutzers als HTML in die Seite, würde der Browser
  darin enthaltene Skripte ausführen, mit allen Rechten der Seite (Cross-Site-Scripting).
  `<img src=x onerror=alert(1)>` ist die harmlose Probe davon. Ein Angreifer könnte genauso im
  Namen des Opfers schreiben oder später sein Token stehlen.
- **Womit eingesetzt:** als React-Textinhalt (`{message.content}`). React legt dafür einen
  Textknoten an, der Browser liest ihn nie als HTML. `dangerouslySetInnerHTML` und `innerHTML`
  kommen im Quelltext nicht vor. Gespeichert wird der Text unverändert: Entschärft wird beim
  Anzeigen, weil erst dort feststeht, dass es HTML ist.
- **2000 Zeichen ohne Leerzeichen:** `overflow-wrap: anywhere` erlaubt den Umbruch mitten im Wort.
- **Leer** heisst: nichts oder nur Leerzeichen und Zeilenumbrüche. Der Knopf ist dann gesperrt und
  Enter tut nichts. Der Server lehnt leere Nachrichten zusätzlich mit `400` ab.

### S7 Senden schlägt fehl

| Fall | Meldung |
|---|---|
| `502`, `503`, `504` oder keine Antwort | «Nachricht nicht gesendet: Der Server ist gerade nicht erreichbar. Dein Text ist noch da, versuch es gleich nochmals.» |
| `400`, `413` | «Nachricht nicht gesendet: Der Server hat sie abgelehnt. Kürze oder ändere den Text.» |

- Das Eingabefeld wird **erst nach `202`** geleert. So kann kein Fehler den Text löschen.
- Während des Sendens sind Feld und Knopf gesperrt, damit ein zweiter Klick die Nachricht nicht
  doppelt schickt.
- Senden bleibt auch bei unterbrochenem Stream erlaubt. Die beiden Wege sind unabhängig, und oft
  geht das Senden schon wieder, bevor der Stream neu verbunden ist.
- Die Seite sendet nie von selbst nochmals. Bei einem Zeitablauf weiss sie nicht, ob die Nachricht
  angekommen ist, und der Server vergibt jedes Mal eine neue `id`. Ein zweiter Versuch könnte sie
  doppelt speichern; das soll die Person selbst entscheiden.

### S8 Quelltext

Aus `CLAUDE.md` sinngemäss: Namen auf Englisch, Kommentare und Texte der Oberfläche auf Deutsch;
Kommentar über jeder Komponente und Funktion, der sagt, *warum* es sie gibt; ein Ergebnis pro
Zeile statt verschachtelter Aufrufe; kurze Funktionen; keine Bibliothek ausser React.
`node_modules/`, `dist/` und `.env` stehen in `.gitignore`.

## 6 Extras

Keine. Sie sind freiwillig, und jedes wäre zusätzlicher Vertrag, der S1 bis S8 stören kann.

## 7 Abnahmekriterien

| Nr | Messbares Kriterium | Handgriff, der es prüft |
|---|---|---|
| S1 | Seite erscheint; genau ein veröffentlichter Port, `127.0.0.1:8080` am `gateway` | Frischer Klon, `cp .env.example .env`, `docker compose up -d --build`, Browser öffnen; `docker compose ps --format "{{.Service}} {{.Ports}}"` zeigt `->` nur beim `gateway` |
| S2 | Höchstens 50 Nachrichten, Zeiten von oben nach unten aufsteigend, jede mit Name und Uhrzeit | Namen eingeben, «General» wählen; Vergleich mit `curl "http://localhost:8080/messages?roomId=3f2b1c4e-0000-0000-0000-000000000001"` |
| S3 | 6 gesendet, in jedem Fenster genau diese 6 neu, jede nach höchstens 2 s; eigene rechts und farbig, fremde links und hell | Zwei Fenster, «Anna» und «Ben», beide in «General», je drei Nachrichten |
| S4 | 0 Nachrichten aus A im Raum B; nach dem Wechsel Verlauf von A und die nächste Nachricht live | Drittes Fenster in «Projekt», in «General» schreiben, dann links auf «General» klicken, nochmals schreiben |
| S5 | Banner erscheint, verschwindet ohne Neuladen; beide Nachrichten in beiden Fenstern genau einmal | `docker compose restart chat-service`, aus dem anderen Fenster zwei Nachrichten senden, sobald es geht |
| S6 | Text `<img src=x onerror=alert(1)>` lesbar, kein Alarm; 2000 Zeichen umgebrochen, kein waagrechtes Scrollen; bei leerem Feld Knopf gesperrt | Die drei Nachrichten eingeben; 2000 Zeichen mit `"x".repeat(2000)` in der Browser-Konsole erzeugen |
| S7 | Meldung aus Kapitel 5 erscheint in höchstens 10 s, Text steht noch im Feld; nach dem Start wird er gesendet und das Feld ist leer | `docker compose stop chat-service`, senden; `docker compose start chat-service`, nochmals senden |
| S8 | Über jeder Komponente und Funktion ein Kommentar; `.env` und `node_modules` nicht im Repo | Quelltext lesen; `git ls-files \| grep -E "(^\|/)\.env$\|node_modules"` gibt nichts aus |

## 8 Tests

| Test | Prüft |
|---|---|
| `MessageItem.test.tsx` | **S6:** Eine Nachricht mit `<img src=x onerror=alert(1)>` wird gerendert. Der Text steht wörtlich da, und im Ergebnis gibt es kein `img`-Element. |
| `ChatRoom.test.tsx` | **S5:** Eine Nachricht kommt über den Stream, der Stream bricht ab, nach der Neuverbindung liefern Verlauf *und* Stream dieselbe Nachricht nochmals und eine verpasste dazu. Beide stehen genau einmal da. |
| `ChatRoom.test.tsx` | **S7:** `POST` antwortet mit `502`. Die Meldung erscheint, der Text steht noch im Feld. |
| `App.test.tsx` | **S4:** Nach dem Raumwechsel ist nichts aus dem alten Raum zu sehen, sein Stream ist geschlossen. |
| `useRoomMessages.test.ts` | **S5:** Reihenfolge Stream vor Verlauf, zweites Laden, neuer Stream nur nach `CLOSED`, Aufräumen beim Verlassen. |
| `mergeMessages.test.ts` | Doppelte `id` wird übersprungen, sortiert wird nach Zeit. |
| `MessageHistoryIntegrationTest` (Java) | Verlauf: nur der eigene Raum, höchstens 50, älteste zuerst, `400` bei ungültiger `roomId`. |
| `MessageHistoryWithoutDatabaseTest` (Java) | Ohne Datenbank startet der Dienst, der Verlauf antwortet mit `503`. |

Die Tests laufen ohne `npm` auf dem Rechner:

```bash
docker build --target test -f gateway/Dockerfile .   # Tests der Oberfläche
mvn clean test                                       # Tests der Java-Dienste
```

## 9 Bekannte Grenzen

- **Höchstens sechs Tabs:** Ein Browser öffnet über HTTP/1.1 nur sechs Verbindungen pro Adresse,
  und jeder offene Raum belegt eine. Ab dem siebten Tab im selben Browser wartet die Seite. Abhilfe
  wäre HTTP/2, das Browser nur mit TLS sprechen.
- **Mehr als 50 verpasste Nachrichten** nach einem Neustart ergeben eine Lücke (S5).
- **Kein Schutz vor falschen Namen**, bis Keycloak dazukommt (Kapitel 1).
