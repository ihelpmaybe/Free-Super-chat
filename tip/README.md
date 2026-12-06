# Tip page (Free Super Chat)

Live: https://ihelpmaybe.github.io/free-super-chat/tip/

Static tip UI for viewers. Host desk lives in `../host/`. Product hub: `../` (repo root).

Not financial advice. No Ops desk in this folder. No secrets.

## Config

The public hub tip page ships with an **empty** API on purpose (download/demo). When you stream, boot desk + tip relay, then set:

```js
window.__PULSETEXT_API__ = "https://tips.yourdomain.com";
```

That must be **your** tip relay HTTPS origin (only while you run a show). See `../host/README.md`.
