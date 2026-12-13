# Rocket Car Arena · Alpha 1.10

## Avvio su Mac

1. Installa una versione LTS recente di [Node.js](https://nodejs.org/) (22.12 o successiva).
2. Estrai lo ZIP. Nel Terminale scrivi `cd ` con uno spazio, trascina la cartella estratta `rocket-car-arena` nella finestra del Terminale e premi Invio.
3. Esegui `npm ci` per installare le dipendenze, poi `npm run dev` per avviare il gioco.
4. Apri **http://localhost:3000/** in Chrome, Safari o Firefox aggiornato. In Gioca scegli la difficoltà e premi **Inizia partita**. Tieni aperto il Terminale durante la sessione. Premi **Ctrl+C** nel Terminale per fermare il server.

Se macOS o il browser intercettano Command destro e i tasti premuti insieme, puoi assegnare Air Roll a un tasto diverso in **Impostazioni**. Il gioco richiede WebGL 2. Su smartphone e tablet compaiono i comandi touch. Usa il joystick a sinistra e i pulsanti Salto, Turbo, Camera e Drift / Roll. Tieni premuto il tasto con due barre accanto al joystick per derapare a terra o ruotare in aria. Su tastiera il drift è C. Per volare, salta e attiva il turbo. Usa su e giù per scegliere l’inclinazione. Per fare un flip, mantieni una direzione sul joystick e premi Salto una seconda volta. Su mobile si gioca in orizzontale. Se giri lo schermo in verticale durante la partita, il timer si ferma e riparte quando torni in orizzontale.

### Esplosioni gol

Apri **Ricompense → Esplosioni gol** e usa **Anteprima** per vedere anche gli effetti ancora bloccati. Gli effetti si sbloccano al livello indicato. Dopo lo sblocco puoi usare **Equipaggia** per i gol della tua squadra oppure scegliere **Nessuna esplosione**, l’impostazione iniziale.

### Configurazione della versione compilata

`npm run build` produce i file statici in `dist/`. `npm run preview` avvia la versione compilata sullo stesso indirizzo locale. Ferma prima il server di sviluppo se occupa la porta 3000.

## Profili già esistenti

Usando lo stesso indirizzo, la stessa porta e lo stesso profilo del browser della 0.9, la Alpha 1.10 legge i dati locali automaticamente. Se aprivi la 0.9 con doppio clic sul file HTML, il browser conserva quei dati in uno spazio diverso.

Per trasferire quel profilo, apri la vecchia pagina **originale** nello stesso browser di prima. Nella console degli strumenti per sviluppatori digita `localStorage.getItem('rca-profile')` e premi Invio. Se il risultato è `null`, quel browser non trova un salvataggio per la pagina aperta. In Chrome, quando il risultato contiene il tuo profilo, digita `copy(localStorage.getItem('rca-profile'))` per copiare il JSON negli appunti. Salvalo in un file di testo semplice chiamato `rca-profile.json`. Apri **Profilo → Importa JSON** nella Alpha 1.10, scegli quel file e conferma la sostituzione. Usa **Esporta JSON** quando vuoi conservare un backup.

## Dove si trova il codice

| File | Cosa contiene |
| --- | --- |
| `src/arena.js` | Campo, porte e ricariche |
| `src/physics.js` | Simulazione, auto, pallone, CPU, timer e punti |
| `src/scene.js` | Stadio, illuminazione, rendering e telecamere |
| `src/models.js` | Carrozzerie, ruote e pannelli del pallone |
| `src/input.js` | Comandi e relative impostazioni |
| `src/profile.js` | Profili, risultati ed esperienza |
| `src/main.js`, `index.html`, `src/style.css` | Lobby, partita e interfaccia |
| `original/rocket_car_arena_v09.html` | Copia integra del prototipo originale |

## Test

`npm test` controlla la simulazione e i profili. Per il test in Chromium, avvia prima il gioco e usa `npm run test:browser`. Su Mac il test cerca Chrome in Applicazioni. Puoi indicare un altro browser Chromium tramite `CHROME_PATH` e un altro indirizzo tramite `RCA_TEST_URL`.

Per verificare i comandi touch in Chromium, usa `npm run test:mobile` con lo stesso server. Il test simula due dita sullo schermo e controlla la sospensione in verticale e la ripresa in orizzontale.
