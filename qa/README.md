# Test end-to-end (Puppeteer)

Prerequisiti: database con i dati DEMO, API su http://localhost:8000 e frontend SSR su http://localhost:4200
(`npm run build:ssr:dev && npm run serve:ssr:dev` nella cartella frontend).

```bash
cd qa
npm init -y && npm install puppeteer
DEMO_PW='<password DEMO indicata nel README principale>' node e2e.js
```

Esegue login, area aziendale, builder (desktop e mobile), sito pubblicato e pannello admin;
salva gli screenshot in `docs/screens/` (o in `SHOTS_DIR`). Crea solo dati marcati "TEST QA".
