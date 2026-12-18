# Chat-Oberfläche – Umsetzungsplan

> **Spezifikation:** [`docs/spec-chat-oberflaeche.md`](spec-chat-oberflaeche.md)
> **Vorbild:** [`docs/plan-live-zustellung.md`](plan-live-zustellung.md)
> **Architektur:** [`../PLANUNG.md`](../PLANUNG.md), Abschnitte 2.2, 3.1 und 5

**Ziel:** Unter `http://localhost:8080` chatten zwei Browserfenster miteinander. Man wählt einen
Namen, betritt einen Raum, liest den Verlauf, schreibt und sieht live, was die anderen schreiben.
Der `gateway` ist der einzige Dienst mit offenem Port.

**Tech-Stack:** React 19, TypeScript, Vite, Vitest mit Testing Library, nginx; am `chat-service`
zusätzlich Spring JDBC.

---

## Regeln für diesen Plan

* Der Plan liegt **committet und gepusht** auf GitHub, bevor Schritt 1 beginnt.
* **Ein Schritt = ein Commit.** Commit-Message auf Deutsch, wie im Schritt angegeben.
* Ab dem ersten Schritt wird am bestehenden Text **nichts mehr geändert**. Umgeplant wird nur als
  eigener Eintrag mit **Änderungsgrund** am Ende («Änderungen am Plan»), in einem eigenen Commit.
* Einzige Ausnahme ist das Feld **«Geprüft und korrigiert»**. Es wird nach jedem Schritt
  ausgefüllt: was geprüft wurde, was geändert wurde, und in Stichworten die Antworten auf die
  Verständnisfragen zum Code (`.claude/rules/grill-regeln.md`).

## Vorgaben für jeden Auftrag an die KI

Jeder Auftrag unten beginnt sinngemäss mit diesem Text:

> Halte dich an `CLAUDE.md` (Code Englisch, Kommentare Deutsch, ein Ergebnis pro Zeile, kurze
> Funktionen, Kommentar über jeder Klasse, Komponente und Funktion, der das Warum erklärt). Lies
> zuerst `docs/spec-chat-oberflaeche.md` und die genannten Dateien. Ändere nur, was der Schritt
> verlangt. Zeig mir am Schluss den Testlauf und stell mir zwei bis drei Fragen zum neuen Code,
> bevor du committest.

---

## Schritt 1: Verlauf lesen am chat-service

* **Ziel:** `GET /messages?roomId=<uuid>` liefert die neusten 50 Nachrichten eines Raums, älteste
  zuerst, im gleichen JSON wie der Stream (Spezifikation 3 und 3.2). Ohne Datenbank antwortet nur
  dieser Aufruf mit `503`, Senden und Stream laufen weiter.
* **Warum an dieser Stelle:** Es ist die einzige Änderung am Backend, und die Oberfläche braucht
  den Verlauf für S2 und für S5. Der Schritt lässt sich allein mit Java-Tests prüfen, bevor es
  einen `gateway` oder eine Seite gibt.
* **Auftrag an die KI:**
  > Ergänze den `chat-service` um `GET /messages?roomId=<uuid>` (Spezifikation 3 und 3.2). Neue
  > Klasse `repository/MessageHistoryRepository` mit `JdbcTemplate`: liest mit
  > `ORDER BY sent_at DESC LIMIT 50` und dreht die Liste danach um. Rückgabe ist eine Liste des
  > vorhandenen Records `ChatMessage`. Der Endpunkt kommt in den `MessageController`. Ist die
  > Datenbank nicht erreichbar, antwortet der `MessageExceptionHandler` mit `503`. Der Dienst muss
  > ohne Datenbank starten und spätestens nach 2 s aufgeben (Hikari `connection-timeout` und
  > `initialization-fail-timeout`). In `pom.xml` `spring-boot-starter-jdbc`, den
  > PostgreSQL-Treiber und Testcontainers `postgresql` ergänzen, in `docker-compose.yml` die
  > Postgres-Variablen für den `chat-service`, aber **kein** `depends_on: postgres`. Tests:
  > `MessageHistoryIntegrationTest` mit dem Schema aus `postgres/init.sql` und
  > `MessageHistoryWithoutDatabaseTest`.
* **Test:**
  * `MessageHistoryIntegrationTest`: nur Nachrichten des eigenen Raums; bei 60 Zeilen genau die
    neusten 50, älteste zuerst; leerer Raum `[]`; fehlende oder ungültige `roomId` → `400`.
  * `MessageHistoryWithoutDatabaseTest`: Dienst startet, `GET /messages` → `503` in weniger als 5 s.
  * `mvn test -pl chat-service` → alle Tests grün, auch die aus Bewertung 2.
* **Commit:** `feat: Verlauf eines Raums mit GET /messages lesen`
* **Geprüft und korrigiert:**
  * **Geprüft:** `mvn test -pl chat-service` → 34 Tests, 0 Fehler, davon 6 neue. Am laufenden
    Stack: `GET /messages` → `200`, ohne `roomId` → `400`. Mit gestopptem Postgres: `GET` → `503`
    nach 2,02 s, `POST` → `202`; nach dem Start von Postgres stand die Nachricht in der Tabelle.
  * **Geändert:** `initialization-fail-timeout: -1` wieder entfernt, obwohl der Auftrag es
    verlangt. Gegenprobe: Der Test bleibt auch ohne die Einstellung grün. Hikari gibt den
    Datenbankfehler von selbst als `SQLException` weiter, Spring macht daraus eine
    `DataAccessException`. Der Kommentar dazu in `application.yml` war falsch.
  * **Verständnisfragen:** `DESC` plus Umdrehen, weil `ASC LIMIT 50` die ältesten 50 gäbe. Kein
    `depends_on: postgres`, weil der Start sonst an der Datenbank hinge. Ohne Postgres `503` nach
    etwa 2 s über `connection-timeout` und `MessageExceptionHandler`. Alle drei richtig.

---

## Schritt 2: gateway mit nginx und leerer React-Seite

* **Ziel:** `docker compose up -d --build` zeigt unter `http://localhost:8080` eine erste
  React-Seite. `/messages` und `/stream` gehen durch den `gateway` an den `chat-service`, der
  Stream ohne Verzögerung (Spezifikation 3.1).
* **Warum an dieser Stelle:** Der Weg Browser → `gateway` → `chat-service` ist das grösste Risiko
  (Puffern, Zeitgrenzen, Neustart mit neuer Adresse). Er lässt sich mit `curl` prüfen, solange die
  Seite noch leer ist. Fehler sind so eindeutig dem Proxy zuzuordnen.
* **Auftrag an die KI:**
  > Lege `web-ui/` als Vite-Projekt mit React 19 und TypeScript an, vorerst nur mit einer
  > Überschrift. Lege `gateway/` an: `nginx.conf` nach Spezifikation 3.1 und ein mehrstufiges
  > `Dockerfile` (Build-Kontext ist das Wurzelverzeichnis) mit den Stufen `dependencies`, `test`,
  > `build` und der nginx-Stufe, die `dist/` ausliefert. In `nginx.conf`: Docker-DNS als
  > `resolver` mit `valid=5s`, Ziel als Variable, `proxy_connect_timeout 2s`, für `/stream`
  > `proxy_buffering off`, `proxy_read_timeout 60s`, HTTP/1.1 mit leerem `Connection`-Header. Neuer
  > Dienst `gateway` in `docker-compose.yml` mit `127.0.0.1:8080:80` als einzigem `ports:`-Eintrag.
  > Ergänze eine `.dockerignore`. Passe in `docs/abnahme.sh` die Prüfung S2 an: erlaubt ist jetzt
  > genau ein Port, und zwar am `gateway`.
* **Test:**
  * `curl -i http://localhost:8080/` → `200` mit HTML; `docker compose ps` zeigt `->` nur beim `gateway`.
  * Stream durch den `gateway` öffnen, Nachricht durch den `gateway` senden → sie erscheint in
    weniger als 2 s; der Stream ist nach 70 s ohne Nachricht noch offen.
  * `docker compose stop chat-service` → `POST /messages` gibt in höchstens 10 s `502` oder `504`;
    nach `start` geht es wieder, ohne den `gateway` neu zu starten.
* **Commit:** `feat: gateway mit nginx als einziger offener Port`
* **Geprüft und korrigiert:**
  * **Geprüft:** `GET /` → `200`, einziger Port `127.0.0.1:8080` am `gateway`. Drei Nachrichten
    durch den Stream nach 0,01 bis 0,03 s. Nach 70 s Stille ist der Stream noch offen (5
    Lebenszeichen) und liefert weiter. `chat-service` gestoppt: `POST` → `502` nach 2,0 s; nach
    `start` wieder `202`, ohne den `gateway` neu zu starten. Mit festem Namen in `proxy_pass` bricht
    `nginx -t` ab: `host not found in upstream "chat-service"`. Test-Build grün.
  * **Geändert:** Die Begründung für `proxy_buffering off` war falsch. Gegenprobe mit allen vier
    Kombinationen: Der Stream hängt nur mit Puffern **und** HTTP/1.0 zusammen, das sind die
    Vorgabewerte. Kommentar in `nginx.conf` und Spezifikation 3.1 berichtigt.
  * **Verständnisfragen:** Kein CORS, weil Protokoll, Host und Port gleich sind. Mit den
    Vorgabewerten hält nginx einzelne Nachrichten zurück. Ohne Variable und `resolver` wird der
    Name nur beim Start aufgelöst. Alle drei richtig.

---

## Schritt 3: Nachrichten holen, senden und zusammenführen

* **Ziel:** Alles, was die Oberfläche mit dem Server redet, liegt in kleinen Funktionen ohne
  Bildschirm: Verlauf laden, senden, Stream mit Neuverbindung, doppelte Nachrichten aussortieren
  (Spezifikation 5, S3 bis S5).
* **Warum an dieser Stelle:** «Nichts verpassen, nichts doppelt» ist die schwierigste Regel des
  Auftrags. Ohne Bildschirm lässt sie sich mit einem nachgebauten Stream gezielt testen. Die
  Bildschirme in Schritt 4 zeigen danach nur noch an, was hier herauskommt.
* **Auftrag an die KI:**
  > Baue in `web-ui/src` ohne Komponenten: `types.ts` (Nachricht, Raum, Benutzer), `rooms.ts`
  > (feste Liste, Spezifikation 3.2), `api/chatApi.ts` mit `loadHistory` und `sendMessage` (wirft
  > einen Fehler, der «nicht erreichbar» und «abgelehnt» unterscheidet), `messages/mergeMessages.ts`
  > (nach `id` aussortieren, nach `sentAt` sortieren), `api/roomStream.ts` (öffnet `EventSource`;
  > ist `readyState` nach einem Fehler `CLOSED`, nach 2 s neu öffnen, sonst verbindet der Browser
  > selbst) und `hooks/useRoomMessages.ts` (nach jedem Öffnen Verlauf laden und 3 s später nochmals,
  > bei Fehler alle 3 s erneut; beim Abbau Stream, Aufrufe und Wartezeiten beenden). Tests für
  > `mergeMessages`, `roomStream` und `useRoomMessages` mit einem nachgebauten `EventSource`.
* **Test:** `docker build --target test -f gateway/Dockerfile .` → grün. Darin mindestens:
  doppelte `id` einmal; `CLOSED` → nach 2 s neuer Stream; dieselbe Nachricht aus Stream und
  Verlauf nach der Neuverbindung genau einmal (S5); nach dem Abbau kommt nichts mehr an (S4).
* **Commit:** `feat: Verlauf, Senden und Live-Stream in der Oberfläche`
* **Geprüft und korrigiert:**
  * **Geprüft:** Test-Build und Produktions-Build grün, 20 Tests. Gegenprobe mit acht einzeln
    eingebauten Fehlern (ohne `id`-Prüfung, Zeiten als Text verglichen, kein neuer Stream nach
    `CLOSED`, immer ein neuer Stream, Wartezeit nicht gestrichen, Verlauf nur einmal geladen,
    Laden nicht beendet, Verlauf vor dem Stream): Jeder macht mindestens einen Test rot.
  * **Geändert:** Das Laden des Verlaufs liegt in einer eigenen Datei `api/historyLoader.ts` statt
    in `useRoomMessages.ts`. Sonst hätte der Hook zwei Aufgaben. Dazu Tests für `chatApi`.
    `roomStream` hat keinen eigenen Test, die Tests von `useRoomMessages` decken es ab.
  * **Verständnisfragen:** Zuerst Stream, dann Verlauf, sonst gibt es eine Lücke. `CLOSED` tritt
    bei einer `502` ein, dann gibt der Browser auf. Zweimal laden, weil der `batch-writer` später
    schreibt. Alle drei richtig.

---

## Schritt 4: Bildschirme

* **Ziel:** Anmeldung und Chat nach Spezifikation 4, mit dem Verhalten S2 bis S7, in einer
  ruhigen Gestaltung, wie man sie von Chat-Apps kennt.
* **Warum an dieser Stelle:** Erst jetzt gibt es etwas anzuzeigen, und jede Regel dahinter ist
  schon getestet. Fehler in diesem Schritt sind Anzeigefehler.
* **Auftrag an die KI:**
  > Baue die Komponenten `LoginScreen`, `ChatScreen`, `RoomList`, `ChatRoom`, `MessageList`,
  > `MessageItem` und `MessageInput` nach Spezifikation 4 und 5. Der Raumwechsel läuft über
  > `key={room.id}` an `ChatRoom`. Text immer als `{message.content}`, nie
  > `dangerouslySetInnerHTML`. Eingabefeld erst nach `202` leeren, während des Sendens sperren.
  > Gestaltung in einer einzigen `styles.css` ohne Bibliothek: Räume links, eigene Nachrichten
  > rechts und farbig, fremde links und hell, sichtbarer Fokus, auf schmalen Fenstern benutzbar.
  > Keine Farbverläufe, keine Emojis als Symbole. Tests nach Spezifikation 8.
* **Test:**
  * `docker build --target test -f gateway/Dockerfile .` → grün, mit den Pflichttests S5 und S6
    und dem Test für S7.
  * Im Browser: S2, S3, S4 und S6 von Hand.
* **Commit:** `feat: Anmeldung und Chat als React-Oberfläche`
* **Geprüft und korrigiert:**
  * **Geprüft:** Test-Build grün, 32 Tests, darunter die Pflichttests zu S5 und S6. Gegenprobe mit
    acht eingebauten Fehlern (Text als HTML, Name als HTML, ohne `id`-Prüfung, Feld vor der Antwort
    geleert, leere Nachricht erlaubt, ohne `key`, Umschalt+Enter sendet, Name nicht gemerkt): Jeder
    macht mindestens einen Test rot. S1 bis S7 mit einem Skript im echten Chrome 158 durchgespielt,
    an einem Wegwerf-Stack mit eigener Datenbank: alle bestanden.
  * **Geändert nach dem Blick auf die Bilder:** Die dunkle Fläche der Anmeldung war leer und zeigt
    jetzt die Sprechblase aus dem Tab. Der Fokusrahmen der Felder war doppelt.
  * **Aufgefallen:** Scrollt man nach oben und trifft in denselben 16 ms eine Nachricht ein, springt
    die Liste trotzdem nach unten, weil der Browser das Scrollen erst mit dem nächsten Bild meldet
    (0 von 20 Versuchen blieben oben, mit zwei Bildern Abstand 20 von 20). Bewusst gelassen: Ein
    Mensch merkt davon nichts.
  * **Verständnisfragen:** React macht aus `{message.content}` einen Textknoten, kein Element. Ohne
    `key` blieben die Nachrichten des alten Raums stehen. Das Feld wird erst nach der Antwort
    geleert, sonst wäre der Text bei einer `502` weg. Alle drei richtig.

---

## Schritt 5: Abnahme und Dokumente

* **Ziel:** S1 bis S8 bestehen im echten Chrome. `README.md` sagt, wie man startet, die Tabelle
  «Stand» stimmt, `PLANUNG.md` verweist auf die Abweichungen (Spezifikation 1).
* **Warum zum Schluss:** Erst wenn alle Szenarien bestehen, stimmt die Beschreibung.
* **Auftrag an die KI:**
  > Prüfe S1 bis S8 nach Spezifikation 7, S1 in einem frischen Klon. Trage pro Szenario ein, was
  > du gemessen hast, auch wenn etwas nicht besteht. Führe dann `README.md` nach: Start in drei
  > Befehlen, Tabelle «Stand», Tests der Oberfläche. Setze in `PLANUNG.md` 2.2, 3.1 und 5 je einen
  > Hinweis «Stand Bewertung 3», ohne den alten Text zu löschen.
* **Test:** Tabelle aus Spezifikation 7 vollständig mit Messwerten; `mvn clean test` und
  `docker build --target test -f gateway/Dockerfile .` grün;
  `git ls-files | grep -E "(^|/)\.env$|node_modules"` leer.
* **Commit:** `docs: README und Planung für die Chat-Oberfläche nachführen`
* **Geprüft und korrigiert:**
  * **Geprüft:** Frischer Klon von GitHub (`cdd32e0`) mit `.env` aus `.env.example` und leerer
    Datenbank. Weil der eigene Stack Port 8080 belegt, lief der Klon auf Port 8090 und in einem
    eigenen Netz. S1 bis S7 spielte ein Skript im echten Chrome 158 durch:

    | Nr | Gemessen | Ergebnis |
    |---|---|---|
    | S1 | Seite `200`, einziger Port am `gateway`; Senden klappt 8,5 s nach `up -d` | bestanden |
    | S2 | 50 von 55 Nachrichten, gleich wie der Server, älteste oben, alle mit Absender und Zeit | bestanden |
    | S3 | 6 Nachrichten je genau einmal, nach 37 bis 51 ms; eigene blau rechts, fremde grau links | bestanden |
    | S4 | 0 Nachrichten aus A in B, nach dem Wechsel Verlauf von A, live nach 32 ms, kein Neuladen | bestanden |
    | S5 | Hinweis nach 1,0 s, beide Nachrichten in beiden Fenstern genau einmal, 0 Duplikate | bestanden |
    | S6 | Angriff steht als Text da, 0 Alarme; 2000 Zeichen auf 26 Zeilen, 0 px zu breit; leer: 0 Aufrufe | bestanden |
    | S7 | Meldung nach 2,4 s, Text noch im Feld, nach dem Start gesendet | bestanden |
    | S8 | 91 Funktionen, Komponenten und Tests mit Kommentar; keine `.env`, kein `node_modules` im Repo | bestanden |

  * **Bewertung 2 nochmals geprüft:** `docs/abnahme.sh` im selben Klon, mit angepasstem Netznamen:
    S1 bis S7 OK, `mvn clean test` mit 45 Tests ohne Fehler. S8 schlug an, weil das Suchmuster
    `Stream\.` ein Satzende in einem Kommentar traf («… wie im Live-Stream.»). Satz umformuliert,
    danach kein Treffer mehr.
  * **Verworfen:** Ein Healthcheck für RabbitMQ, der Port 5672 prüft. Er beseitigt die `503` kurz
    nach dem Start, aber bis zur ersten Nachricht dauert es 25,3 s statt 17,8 s.
  * **Verständnisfragen:** Nach `up -d` ist der `gateway` sofort da, der `chat-service` und
    RabbitMQ noch nicht. Der Nachhol-Puffer liegt im Speicher und ist nach einem Neustart leer,
    darum kommt das Verpasste aus der Datenbank. Beide richtig.

---

## Änderungen am Plan

_Jede Änderung kommt hier als eigener Eintrag mit Datum, betroffenem Schritt und Änderungsgrund
dazu, in einem eigenen Commit._
