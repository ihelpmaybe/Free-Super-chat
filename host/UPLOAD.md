# PulseTEXT host stack (desk + tip relay)

Upload **everything in this folder** to your **backend / host** GitHub repo.

This is **not** the public tip page. Callers use your separate Pages repo
(`npm run payer:pages` from a full checkout, or your front repo).

## Do not upload

- `.env` / secrets
- `data/` / `*.sqlite`
- `node_modules/`

## After upload

```bash
npm install
cp .env.example .env
npm run dev          # desk on :8787
# VPS tip relay: see relay/README.md
```

## Wire to tip page (front repo)

1. Tip page `config.js`: `window.__PULSETEXT_API__ = "https://YOUR-RELAY";`
2. Desk Settings: Tip relay URL + token, Website origin = Pages origin
