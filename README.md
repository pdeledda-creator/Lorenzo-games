# Lorenzo Games

Giochi da browser, senza installazione.

## Rocket Car Arena

Calcio con le auto, 1v1 contro il computer. Versione attuale: Alpha 1.10.

Nel repo ci sono due cartelle, e servono a cose diverse:

| Cartella | Cosa contiene | Quando si tocca |
| --- | --- | --- |
| `rocket-car-arena-sorgente/` | Il progetto vero: il codice leggibile in `src/`, i test, le specifiche | Ogni volta che si cambia il gioco |
| `rocket-car-arena/` | Il gioco compilato che il sito mostra (`index.html` + `assets/`) | Solo per pubblicare: ci va il contenuto di `dist/` dopo `npm run build` |

Per pubblicare una nuova versione: aggiornare il sorgente, eseguire `npm run build` nella cartella del sorgente, poi sostituire il contenuto di `rocket-car-arena/` con quello di `dist/`.
