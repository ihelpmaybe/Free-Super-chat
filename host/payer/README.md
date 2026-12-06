# PulseTEXT payer site

Static tip UI. No wallet and no host URL baked in. Treasury comes from `GET /v1/assets`.

## Bundle for GitHub Pages

```bash
npm run payer:pages
```

Creates `dist/payer-pages/` and `dist/pulsetext-payer-pages.zip`.

## Point at your VPS relay

```js
window.__PULSETEXT_API__ = "https://tips.yourdomain.com";
```

That origin is your host-owned relay (see `relay/README.md`). Not the stream PC.

On the desk: Tip relay URL + token, **Website origin** = the Pages origin (e.g. `https://YOURUSER.github.io`).

Never expose `:8787`.
