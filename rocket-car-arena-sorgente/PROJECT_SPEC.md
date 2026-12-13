# Rocket Car Arena — specifiche

## Identità e tecnologia

Rocket Car Arena è un gioco di calcio con auto, giocabile nel browser. Ambientazioni, carrozzerie e progressione sono originali. La Alpha 0.9 usava Canvas 2D con proiezione manuale e collisioni artigianali. Il file originale integrale è conservato in `original/rocket_car_arena_v09.html`.

La Alpha 1.10 usa Three.js per modelli, materiali, luci e telecamera. Rapier 3D (WebAssembly) simula corpi rigidi, contatti e rotazione del pallone a 120 passi al secondo. Vite avvia e impacchetta il progetto. La grafica e le collisioni condividono la geometria del campo. I profili mantengono il formato e la chiave `rca-profile`. I comandi si salvano separatamente.

## Partita

- Visuale 3D in terza persona dietro l’auto. Car Cam segue la direzione dell’auto e Ball Cam inquadra il gioco verso il pallone. La telecamera si accorcia in prossimità delle superfici.
- Campo di 108 × 160 unità di gioco, con angoli arrotondati. Raccordi continui tra pavimento, pareti e soffitto, percorribili anche dal pallone. Le auto possono guidare sulle pareti e avanzare sul soffitto per un breve periodo prima di cadere.
- Porte larghe 34, alte 13 e profonde 12 unità di gioco, percorribili in auto. Un gol vale quando il pallone ha superato completamente la linea all’interno della porta.
- Collisioni tra tutte le auto e con il pallone. La sterzata entra e si rilascia gradualmente. Turbo con ricariche sul campo, salto, doppio salto, flip direzionali e Air Roll.
- Partite da 3 minuti di gioco. A 0:00 l’azione continua fino al contatto della palla con il pavimento o a un gol. Se il risultato è in parità, si passa ai supplementari a golden gol.
- Modalità previste: 1v1, 2v2, 3v3, 4v4, allenamento libero e partita personalizzata. Gli altri giocatori sono inizialmente controllati dal computer. Multiplayer in una fase successiva. Nessun torneo.
- Difficoltà disponibili dall’inizio: STARTER, ROOKIE, PRO, ELITE e GOD. Tutti i bot usano il turbo quando sono allineati e lontani dalla palla. Le difficoltà più alte aumentano progressivamente durata e frequenza delle raffiche, velocità di risposta, anticipazione e uso dei salti. Il bot PRO, in difesa, prova a rientrare tra la palla e la propria porta e frena se rischia di spingere la palla verso la rete.

## Comandi predefiniti e personalizzazione

| Azione | Tasto |
| --- | --- |
| Accelerare, retromarcia e sterzare | Frecce |
| Attivare o disattivare il turbo | Shift destro |
| Saltare e fare il doppio salto | Option destro |
| Flip direzionale | Tieni una o più direzioni (anche ← o →) e premi Option destro al secondo salto |
| Drift | Tieni premuto C e sterza a terra |
| Volo | Salta e attiva il turbo, usa su e giù per inclinare il muso |
| Air Roll | Tieni premuto Command destro in aria |
| Passare da Car Cam a Ball Cam e viceversa | L |
| Mettere in pausa o riprendere | Spazio |
| Aprire o chiudere il tabellone | TAB |

Tutti i tasti sono personalizzabili. Un tasto già assegnato scambia i due comandi, per mantenere una configurazione utilizzabile. Le scorciatoie di sistema di macOS possono avere precedenza sulle combinazioni con Command.

Le partite touchscreen si giocano in orizzontale. In verticale, la partita aspetta che il dispositivo venga ruotato. Su touchscreen l’indicatore della telecamera è sopra il joystick a sinistra e la barra del turbo è sopra i pulsanti a destra. Su touchscreen il joystick controlla accelerazione, retromarcia e sterzo. Salto, Turbo e Camera sono a destra. Il tasto Drift / Roll è rappresentato da due barre ai piedi del campo, accanto al joystick. Per un flip, mantieni premuto il joystick nella direzione desiderata durante il secondo salto.

## Arene

Tutte sbloccate all’inizio e selezionate casualmente a ogni nuova partita quando il catalogo sarà completo. Geometria, porte e posizioni delle ricariche sono identiche. Cambia soltanto l’ambientazione esterna.

| Arena | Ambientazione |
| --- | --- |
| Dark Galaxy | Pianeta alieno |
| Atlantis | Fondale oceanico |
| Sky District | Città sopra le nuvole |
| Pirate Bay | Isola dei pirati |
| Jurassic Valley | Giungla con dinosauri |
| Ocean Carrier | Portaerei |
| Viking Land | Villaggio vichingo |
| Dragon Kingdom | Regno medievale con draghi |
| Gladiator City | Antica Roma |
| Robot Valley | Vallata con giganteschi robot |

## Garage e officina

Dieci auto normali con carrozzerie originali, dettagli, ruote realistiche, fari, spoiler, riflessi e animazioni. Si sbloccano salendo di livello. La colonna dei riferimenti indica la direzione stilistica, con forme, dettagli e asset originali.

| Modello originale | Riferimento |
| --- | --- |
| Thunder | Octane |
| Vortex | Fennec |
| Inferno | Dominus |
| Titan | Merc |
| Falcon | Jäger |
| Scorpion | Mantis |
| Diablo | Lamborghini Huracán |
| Storm | Nissan Skyline |
| Velocity | McLaren 570S |
| Panther | Porsche Macan |

Ogni 10 livelli si ottiene un pezzo casuale per la propria auto speciale. Sono possibili doppioni. L’auto speciale diventa disponibile quando sono presenti tutti i pezzi necessari. Thunder è disponibile dal livello 1 e Vortex si sblocca al livello 5. Le soglie delle altre auto e la ricetta dell’auto speciale verranno definite con i prossimi aggiornamenti di Garage e Officina.

## Punti prestazione e risultati

| Evento | Punti |
| --- | ---: |
| Gol | 100 |
| Parata | 50 |
| Parata epica | 75 |
| Assist | 50 |
| Tiro in porta | 10 |
| Tocco del pallone | 2 |
| Autogol | 0 |

Nessun bonus per gol aerei o dalla distanza. Una parata è epica quando viene respinto un tiro in porta entro 14 unità dalla linea di porta. Vale 75 punti e conta come una parata nel tabellone. A fine partita, il giocatore con più punti prestazione riceve il titolo MVP. In caso di parità, la Alpha 1.10 mostra “MVP a pari merito”, come la 0.9. Punti prestazione, XP e punteggio sono grandezze distinte. Gli assist entreranno con le partite a squadre.

Dopo un gol personale o una parata, lo schermo mostra un avviso con il nome dell’azione e i punti assegnati.

## Esperienza e livelli

100 livelli, con difficoltà progressiva. Vittoria 400 XP, sconfitta 150 XP, abbandono e allenamento libero 0 XP. Nessun limite giornaliero alle partite.

| Livello da raggiungere | XP necessari dal livello precedente |
| --- | ---: |
| 2–5 | 500 |
| 6–10 | 1.000 |
| 11–20 | 2.500 |
| 21–30 | 4.000 |
| 31–40 | 6.000 |
| 41–50 | 8.000 |
| 51–60 | 10.000 |
| 61–70 | 12.500 |
| 71–80 | 15.000 |
| 81–90 | 20.000 |
| 91–99 | 25.000 |
| 100 | 50.000 |

## Lobby e personalizzazione

- Menu a sinistra e modello 3D dell’auto equipaggiata a destra. Sezioni Play (Gioca), Garage, Officina, Inventario, Profilo, Ricompense e Impostazioni.
- In partita, comandi in basso a sinistra, barra del turbo con percentuale in basso a destra, punteggio e timer in alto al centro, pausa in alto a destra e tabellone tramite TAB.
- Colori, vernici, ruote, adesivi, effetti del turbo, scie ed esplosioni dei gol.
- Profilo con nickname, avatar, banner e titoli. Titoli sbloccabili attraverso livelli e obiettivi speciali. Salvataggio dei progressi.
- Nessun acquisto con denaro reale.

## Esplosioni gol

Le esplosioni sono ricompense cosmetiche legate al livello di esperienza. Si possono vedere in **Ricompense → Esplosioni gol** prima dello sblocco. La scelta iniziale è **Nessuna esplosione**. Si può equipaggiare una ricompensa sbloccata oppure disattivarla in qualsiasi momento. La scelta vale per i gol della propria squadra e viene salvata nel profilo.

| Livello | Esplosione |
| --- | --- |
| 1 | Nebulosa |
| 5 | Onda abissale |
| 12 | Impulso digitale |
| 22 | Buco nero |
| 35 | Corona solare |

## Perimetro della Alpha 1.10

Motore grafico 3D, Thunder e Inferno dettagliate, pallone con pannelli e rotazione fisica, campo condiviso tra grafica e simulazione, curve percorribili, guida su pareti e soffitto, collisioni, salti, flip, telecamera con anti-attraversamento e 1v1 con cinque difficoltà. L’arena disponibile è Dark Galaxy. Thunder e Vortex sono pilotabili e Inferno è l’auto della CPU. La lobby mantiene i progressi, le modifiche al profilo, i titoli di livello e la vernice. Officina e Inventario sono voci della lobby in attesa dei sistemi completi.
