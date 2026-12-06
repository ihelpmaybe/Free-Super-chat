# Free Super Chat

**One product.** 0% fee Super Chat for PulseChain streams. (Desk installer binary may still be named PulseTEXT.)

| Piece | Path | What |
|-------|------|------|
| Hub / download | `index.html` | Installer peek + links |
| Tip page (viewers) | `tip/` | Wallet tip + spoken line |
| Host desk (stream PC) | `host/` | Ops + overlay + tip relay source |
| Installer | GitHub Releases | `PulseTEXT-Desk-Setup.exe` |

## Public faces

| | |
|---|---|
| Hub | https://ihelpmaybe.github.io/free-super-chat/ |
| Tip | https://ihelpmaybe.github.io/free-super-chat/tip/ |
| Installer | [1.0.1 Setup.exe](https://github.com/ihelpmaybe/Free-Super-chat/releases/download/1.0.1/PulseTEXT-Desk-Setup.exe) |

### Checksum (1.0.1)

| File | SHA-256 |
|------|---------|
| `PulseTEXT-Desk-Setup.exe` | `3fc42919eca0e127266f9bee22936ecb3541ffa027f3eb19ef8f5f82c44d7a3c` |

## Host desk (stream PC)

```bash
cd host
cp .env.example .env
npm install
npm run dev
```

Ops: `http://127.0.0.1:8787/ops` · Overlay: `http://127.0.0.1:8787/overlay`  
**Never expose port 8787 to the internet.** Full runbook: `host/README.md`.

Tip page `config.js` points at your public tip relay HTTPS origin — see `tip/README.md`.

## Folded repos

This tree replaces the old three-way split:

- `PulseTEXT-front` → `tip/` (legacy repo should redirect here)
- `PulseTEXT-back` → `host/` (legacy private clone redirects here)
- Prior Free Super Chat peek → root hub

## Security

No seeds, private keys, or `.env` in git. MIT — see `LICENSE`. Security notes: `SECURITY.md`. Not financial advice.

Hub/tip use the tip-page mark as the interim favicon until a dedicated Free Super Chat brand asset is supplied.
