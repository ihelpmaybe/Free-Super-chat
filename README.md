# Free Super Chat

**0% fee Super Chat for PulseChain streams.**  
One product: Windows host desk + viewer tip page + optional tip relay you boot when you go live.

There is **no shared tip cloud**. The public tip page on the hub is a **download / demo shell** until *you* point it at *your* tip relay. Not financial advice.

(Desk installer filename may still say PulseTEXT.)

## Quick links

| | |
|---|---|
| Hub | https://ihelpmaybe.github.io/free-super-chat/ |
| Tip (demo until you wire a relay) | https://ihelpmaybe.github.io/free-super-chat/tip/ |
| Installer | [PulseTEXT-Desk-Setup.exe 1.0.1](https://github.com/ihelpmaybe/Free-Super-chat/releases/download/1.0.1/PulseTEXT-Desk-Setup.exe) |

### Installer checksum (1.0.1)

| File | SHA-256 |
|------|---------|
| `PulseTEXT-Desk-Setup.exe` | `3fc42919eca0e127266f9bee22936ecb3541ffa027f3eb19ef8f5f82c44d7a3c` |

## What’s in this repo

| Piece | Path | Role |
|-------|------|------|
| Hub | `index.html` | Download + links |
| Tip page | `tip/` | Viewers: name, tip, spoken line |
| Host desk | `host/` | Ops inbox, OBS overlay, tip-relay source |
| Runbook | [`host/README.md`](./host/README.md) | Full setup (desk → tip → relay → OBS) |
| Teach course | [`teach/COURSE.md`](./teach/COURSE.md) | Slideshow · speech · how to teach · Google Slides |

## Teach (slideshow + speech)

End-to-end class for hosts and instructors:

- **Slides:** [`teach/free-super-chat.pptx`](./teach/free-super-chat.pptx)  
- **Speech:** [`teach/SPEECH.md`](./teach/SPEECH.md)  
- **Train the teacher:** [`teach/TEACH-OTHERS.md`](./teach/TEACH-OTHERS.md)  
- **Google Slides import:** [`teach/GOOGLE-SLIDES.md`](./teach/GOOGLE-SLIDES.md)  
- **Servers / Pi / tunnels:** [`host/TIP-RELAY-HOSTS.md`](./host/TIP-RELAY-HOSTS.md)

## How hosts use it

1. **Stream PC** — install the desk (Release EXE) or run from `host/` (`npm install` · `npm run dev`).
2. **Ops** — `http://127.0.0.1:8787/ops` · set payment wallet · leave Ops open while live.  
   **Never expose port 8787 to the internet.**
3. **Tip relay** — only needed when callers tip over the public tip page. Boot it on a machine you choose (see below), put HTTPS in front, set `tip/config.js` → `__PULSETEXT_API__` to that HTTPS origin.
4. **OBS** — browser source `http://127.0.0.1:8787/overlay`.
5. When the show ends, you can shut the tip relay down. Nothing here requires a 24/7 server from us.

Practice without money: set `EMULATE_CHAIN=1` on the desk and point the tip page at `http://127.0.0.1:8788` locally — details in [`host/README.md`](./host/README.md).

## Where to run the tip relay (your choice)

Small Node service (`host/relay/`) + HTTPS. **Not** locked to one cloud.

**Provider links, Pi, tunnels, and the install block:** [`host/TIP-RELAY-HOSTS.md`](./host/TIP-RELAY-HOSTS.md)  
**Full show wiring (desk → OBS):** [`host/README.md`](./host/README.md)

| Option | Good when |
|--------|-----------|
| **VPS** (Hetzner, DigitalOcean, Linode, Vultr, Oracle free, Lightsail, …) | Public callers, simple `https://…` |
| **Raspberry Pi** / home box | Cheap / on-demand; add tunnel or port-forward for the public internet |
| **Tunnel** (Cloudflare / Tailscale / ngrok) | No open home firewall |
| **Local only** | Practice on one PC (`:8788`) — not for public viewers |

## Tip page config

Public hub ships with:

```js
window.__PULSETEXT_API__ = "";
```

Empty on purpose. When your relay is up:

```js
window.__PULSETEXT_API__ = "https://YOUR_TIP_RELAY_ORIGIN";
```

No wallets, seeds, or relay tokens in that file. See [`tip/README.md`](./tip/README.md).

## Security

No seeds, private keys, or `.env` in git. MIT — [`LICENSE`](./LICENSE). Notes: [`SECURITY.md`](./SECURITY.md).

## Folded history

Older split repos map here: `PulseTEXT-front` → `tip/` · `PulseTEXT-back` → `host/` · prior hub peek → root.
