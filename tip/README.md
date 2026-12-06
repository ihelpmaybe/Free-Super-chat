# Tip page (Free Super Chat)

Live demo shell: https://ihelpmaybe.github.io/free-super-chat/tip/

Static UI for viewers (name, tip, spoken line). Host desk: `../host/`. Product hub: repo root.

**Not financial advice.** No Ops desk in this folder. No secrets.

## Demo vs your show

The hub tip page ships with an **empty** tip API:

```js
window.__PULSETEXT_API__ = "";
```

That is intentional. Free Super Chat does **not** run a shared tip server. When **you** stream:

1. Run the host desk on your stream PC.
2. Boot the tip relay on a machine you choose — providers + Pi + tunnels: [`../host/TIP-RELAY-HOSTS.md`](../host/TIP-RELAY-HOSTS.md); full show wiring: [`../host/README.md`](../host/README.md).
3. Set this file to **your** tip relay HTTPS origin (no path, no token, no wallet):

```js
window.__PULSETEXT_API__ = "https://tips.yourdomain.com";
```

4. After the show you can stop the relay; set the value back to `""` on a public fork if you do not want a stale URL.

Local practice on one PC: leave config empty and open the tip page on `127.0.0.1` / `localhost` — it talks to the desk payer on `:8788` automatically.
