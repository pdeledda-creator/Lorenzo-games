# Istruzioni di sviluppo

- Leggere `PROJECT_SPEC.md` prima di intervenire. Il progetto è Rocket Car Arena, un gioco da browser con identità grafica originale.
- Verificare l’obiettivo della versione corrente e lavorare per aggiornamenti piccoli. Conservare il file Alpha 0.9 immutato in `original/`.
- Isolare la geometria del campo, fisica, grafica, input, profilo e interfaccia nei rispettivi moduli. Riusare la stessa geometria di gioco e gli stessi punti di ricarica per ogni arena.
- Tenere la simulazione a passo fisso e indipendente dalla frequenza dei fotogrammi. Verificare raccordi, soffitto, porte, collisioni e camera insieme quando cambia il campo.
- Preservare i salvataggi esistenti. Se il formato cambia, aggiungere una migrazione e una prova con dati della versione precedente. Tenere punti prestazione, punteggio e XP separati.
- Mantenere i comandi predefiniti e la rimappatura. Controllare le azioni sia da tastiera sia dalle voci della lobby pertinenti.
- Usare modelli, ambientazioni e asset originali. Rispettare il perimetro di versione per nuove modalità, cataloghi e ricompense.
- Prima di dichiarare concluso un aggiornamento, eseguire `npm test`, `npm run build` e `npm run test:browser`. Verificare la scena renderizzata, l’avvio della partita e le funzionalità cambiate nel browser.
- Spiegare i cambiamenti in italiano con parole semplici. Indicare verifica svolta, limiti osservati e qualunque decisione significativa presa durante lo sviluppo.
- Per le uscite pubbliche, incrementare la numerazione da Alpha 1.1 a 1.2, 1.3 e così via. Passare alla 2.0 quando il cambiamento lo giustifica e il proprietario del progetto lo concorda. Aggiornare insieme il numero mostrato nella lobby, i metadati del pacchetto, la documentazione e i nomi degli ZIP.
