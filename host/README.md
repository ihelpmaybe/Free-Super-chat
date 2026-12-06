# Free Super Chat — host desk (`host/`)

> Part of the **Free Super Chat** monorepo ([ihelpmaybe/Free-Super-chat](https://github.com/ihelpmaybe/Free-Super-chat)). Tip page: `../tip/`. Hub: repo root. Desk installer may still say PulseTEXT.

**Ops + overlay** run on your **stream PC**. The **tip relay** (`relay/`) is a separate small Node service you boot **when you go live** — there is no always-on shared tip cloud. Callers use `../tip/` (or `npm run payer:pages` from `host/`).

**Never open port 8787 to the internet.** Only the tip relay (behind HTTPS) should be public.

Replace every `YOUR_*` with your values. Never paste seed phrases, private keys, or `RELAY_TOKEN` into GitHub.

| You will end up with | Example |
|----------------------|---------|
| Tip page (viewers) | Hub demo, or your own Pages copy of `tip/` |
| Tip API (HTTPS) | `https://tips.yourdomain.com` or `https://YOUR.IP.sslip.io` — **your** box |
| Ops (you only) | `http://127.0.0.1:8787/ops` |
| Overlay (OBS) | `http://127.0.0.1:8787/overlay` |

Work in this order: **stream PC desk → tip page → tip relay host → wire Ops → OBS → test tip**.

### Where to run the tip relay

Same `relay/` code everywhere. Pick one:

| Host | When it fits |
|------|----------------|
| **Raspberry Pi** / other SBC on your LAN | Cheap always-ready box; Ops stays on the stream PC |
| **VPS** (Hetzner, DigitalOcean, Linode, Oracle free tier, etc.) | Easy public HTTPS for remote callers — Parts 4–6 use Hetzner as a worked example |
| **Home PC / NAS** | Boot only for the show, then shut down |
| **This PC only** | Local practice (`EMULATE_CHAIN` + `:8788`) — not for public viewers |

HTTPS in front of the relay is required for real callers (Caddy examples below). Free Let’s Encrypt via Caddy; optional free `*.sslip.io` hostname if you do not have a domain yet.

---

## 0 · Install tools on the stream PC

1. Install **Node.js 22+** from [nodejs.org](https://nodejs.org) (LTS is fine if it is 22+).
2. Open a terminal:
   - Windows: **PowerShell**
   - macOS/Linux: Terminal
3. Check:

```bash
node -v
npm -v
```

You want `v22` or newer. If `node` is not found, close and reopen the terminal after install.

4. Install **Git** if needed: [git-scm.com](https://git-scm.com).
5. Install **OBS** if you will go live: [obsproject.com](https://obsproject.com).
6. Install a wallet (**MetaMask** or **Rabby**). You only need the **receive address** later — never the seed phrase.

---

## 1 · Run Ops on the stream PC

### 1.1 Clone and install

```bash
git clone https://github.com/ihelpmaybe/Free-Super-chat.git
cd Free-Super-chat/host
cp .env.example .env
npm install
```

On Windows PowerShell, `cp` works. If it does not:

```powershell
Copy-Item .env.example .env
```

Optional (product git identity for this repo only — does not change your global git name):

```bash
npm run git:lock
```

### 1.2 Leave `.env` like this for a real stream

Open `.env` in any editor. For production you mainly need:

```env
PORT=8787
HOST=127.0.0.1
PAYER_PORT=8788
PAYER_HOST=127.0.0.1
CHAIN_ID=369
RPC_URL=https://rpc.pulsechain.com
EMULATE_CHAIN=0
```

- `EMULATE_CHAIN=0` = real PulseChain tips.
- For a wallet-free practice later, set `EMULATE_CHAIN=1` (Part 9).

### 1.3 Start the desk

```bash
npm run dev
```

Leave this window open. You should see the process stay running (no immediate exit).

In a browser on **this same PC**:

1. Open `http://127.0.0.1:8787/ops`
2. You should see the Ops desk UI (inbox / Settings).
3. Open `http://127.0.0.1:8787/overlay` — blank-looking overlay page is normal until you Play a line.

If the page will not load: the `npm run dev` window is not running, or something else already uses port 8787.

---

## 2 · Set your Payment wallet in Ops

1. In the wallet app, add **PulseChain** (chain ID **369**) if it is not there.
2. Copy your **receive address** (`0x` + 40 hex chars). That is `YOUR_SHOW_WALLET`.
3. In Ops → click **Settings**.
4. Field **Payment wallet** → paste the address.
5. Click **Save wallet** (this button only — do not expect one global Save).
6. Turn **Watch PulseChain** **On**.

Do **not** put the seed phrase, private key, or this address into the tip page `config.js`.

---

## 3 · Put the tip page on GitHub Pages

Callers open this URL in chat. It is static files only.

### 3.1 Canonical tip face (recommended)

Public tip for this product already lives at:

```text
https://ihelpmaybe.github.io/free-super-chat/tip/
```

Source is the monorepo folder `tip/` (synced to the hub Pages site). Use that URL as `YOUR_TIP_PAGE_URL` unless you host your own fork.

`YOUR_WEBSITE_ORIGIN` for the hub deploy:

```text
https://ihelpmaybe.github.io
```

### 3.2 Your own Pages fork (optional)

1. Clone [Free-Super-chat](https://github.com/ihelpmaybe/Free-Super-chat).
2. Publish the contents of `tip/` (or run from `host/` after `npm install`: `npm run payer:pages` and upload `dist/payer-pages/`).
3. GitHub → **Settings** → **Pages** → deploy from `main` / root (or your chosen folder).
4. Tip URL shape: `https://YOUR_GITHUB_USERNAME.github.io/YOUR_REPO/` (or `…/tip/` if nested).

Write that down as `YOUR_TIP_PAGE_URL`. Origin only (no path) is `YOUR_WEBSITE_ORIGIN`.

### 3.3 Point `config.js` at the VPS (do this after Part 4 has HTTPS)

Open `tip/config.js` in the monorepo (or the same file on your Pages deploy). It must be **exactly** your relay HTTPS origin — no path, no wallet, no token:

```js
window.__PULSETEXT_API__ = "https://YOUR_TIP_DOMAIN";
```

Examples after the VPS is ready:

```js
window.__PULSETEXT_API__ = "https://tips.yourdomain.com";
// or without a domain yet:
window.__PULSETEXT_API__ = "https://203.0.113.10.sslip.io";
```

Commit, push, wait for Pages to rebuild. Then open `YOUR_TIP_PAGE_URL` — if API is wrong you will see “Tip API not set” / failed `/v1/assets` in the browser Network tab.

---

## 4 · Tip relay host — VPS example (Hetzner)

Skip this if you use a **Raspberry Pi**, home box, or another provider — install Node + clone this repo the same way, then jump to the relay `.env` / HTTPS steps.  
Any Ubuntu 24.04 cloud VM works; these clicks are **Hetzner** as one worked example.

1. Sign up at [console.hetzner.cloud](https://console.hetzner.cloud). Verify phone as `+` country code (US: `+1…`).
2. Open a project (e.g. **Default**).
3. **Create Resource** → **Server**.
4. Pick:
   - Image: **Ubuntu 24.04**
   - Type: smallest shared CPU (e.g. **CX 23**)
   - Location: any
   - Networking: **IPv4** on
5. **SSH key** (recommended):

On your stream PC (PowerShell):

```powershell
ssh-keygen -t ed25519 -C "pulsetext-vps" -f $env:USERPROFILE\.ssh\pulsetext_vps
```

Press Enter for empty passphrase if this key is only for this VPS on a locked PC.

Copy the **public** key (one long line):

```powershell
Get-Content $env:USERPROFILE\.ssh\pulsetext_vps.pub | Set-Clipboard
```

In Hetzner → add SSH key → paste. It must start with `ssh-ed25519`.  
**Wrong:** pasting the `SHA256:…` fingerprint from `ssh-keygen` output.  
**Wrong:** uploading the private file (no `.pub`).

Select that key for the server. Click **Create & Buy now**.

6. When the server is running, copy the public **IPv4** → `YOUR_VPS_IP`.

### 4.1 SSH in

```powershell
ssh -i $env:USERPROFILE\.ssh\pulsetext_vps root@YOUR_VPS_IP
```

macOS / Linux:

```bash
ssh -i ~/.ssh/pulsetext_vps root@YOUR_VPS_IP
```

First connect: type `yes` if asked about the host fingerprint. You should get a `root@…` shell.

---

## 5 · Install Node + relay on the VPS

Still on the VPS as root:

```bash
apt-get update
apt-get install -y ca-certificates curl git
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
node -v
```

Expect Node `v22`+.

### 5.1 Clone the monorepo (relay lives under `host/relay`)

`hetzner-relay.sh` defaults to `/root/Free-Super-chat/host/relay`. Clone like this:

```bash
cd /root
git clone https://github.com/ihelpmaybe/Free-Super-chat.git
cd Free-Super-chat/host/relay
cp .env.example .env
```

If the tree is somewhere else, always pass:

```bash
RELAY_DIR=/path/to/Free-Super-chat/host/relay bash hetzner-relay.sh install
```

### 5.2 Create `RELAY_TOKEN`

```bash
openssl rand -hex 32
```

Copy the hex string somewhere private (password manager). That is `YOUR_RELAY_TOKEN`. You will paste the **same** string into Ops later.

### 5.3 Edit `relay/.env`

```bash
nano .env
```

Make it look like this (fill in your values):

```env
PORT=8790
HOST=127.0.0.1
RELAY_TOKEN=paste_the_openssl_hex_here
DATABASE_PATH=./data/relay.sqlite
PAYER_ORIGIN=https://ihelpmaybe.github.io
```

Notes:

- Use `HOST=127.0.0.1` when Caddy will terminate HTTPS on this box. Ignore `0.0.0.0` in `.env.example` for that setup.
- `PAYER_ORIGIN` = tip page origin (scheme + host, no path). Canonical hub tip uses `https://ihelpmaybe.github.io`. Comma-separate if you have more than one.

Save in nano: `Ctrl+O`, Enter, then `Ctrl+X`.

### 5.4 Start the relay service

```bash
npm install
bash hetzner-relay.sh install
bash hetzner-relay.sh status
```

You want systemd `pulsetext-relay` **active (running)**. If it failed:

```bash
bash hetzner-relay.sh logs
```

Common fail: wrong folder / missing `.env` / `RELAY_DIR` not set.

---

## 6 · Put HTTPS in front of the relay (Caddy)

Callers **must** use HTTPS. Relay listens on `127.0.0.1:8790`; Caddy listens on 80/443.

### 6.1 Firewall first

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
ufw status
```

Do not open 8790 or 8787 publicly.

### 6.2 Option A — you have a domain

1. At your DNS host, create an **A** record: `YOUR_TIP_DOMAIN` → `YOUR_VPS_IP` (example: `tips.yourdomain.com`).
2. Wait until it resolves (can take a few minutes).
3. On the VPS:

```bash
apt-get install -y caddy
```

Edit `/etc/caddy/Caddyfile`:

```bash
nano /etc/caddy/Caddyfile
```

Replace contents with:

```text
YOUR_TIP_DOMAIN {
  reverse_proxy 127.0.0.1:8790
}
```

Then:

```bash
systemctl enable --now caddy
systemctl reload caddy
```

`YOUR_TIP_API_URL` = `https://YOUR_TIP_DOMAIN` (no trailing slash).

### 6.3 Option B — no domain yet (sslip.io)

If your VPS IP is `203.0.113.10`, the hostname is `203.0.113.10.sslip.io`.

Caddyfile:

```text
203.0.113.10.sslip.io {
  reverse_proxy 127.0.0.1:8790
}
```

`YOUR_TIP_API_URL` = `https://203.0.113.10.sslip.io`

Use **your** real IP in both places. Swap to a real domain later the same way (DNS + Caddyfile + tip `config.js` + Ops relay URL).

### 6.4 Prove the relay is public

From **any** machine (or the VPS):

```bash
curl -sS "https://YOUR_TIP_API_URL/health"
```

You want a JSON OK response. If this fails, fix Caddy / DNS / firewall / `hetzner-relay.sh status` before Ops wiring.

Then go back to **Part 3.3** and set front `config.js` to that same `https://…` origin, push, wait for Pages.

---

## 7 · Wire Ops to the VPS + tip page

On the stream PC, desk still running (`npm run dev`). Open `http://127.0.0.1:8787/ops` → **Settings**.

Fill and save **each block separately**:

| Field | Paste | Click |
|-------|--------|--------|
| Payment wallet | `YOUR_SHOW_WALLET` | **Save wallet** |
| Public tip URL | `YOUR_TIP_PAGE_URL` (full Pages URL) | **Save public site** |
| Website origin | `YOUR_WEBSITE_ORIGIN` (e.g. `https://YOU.github.io`) | **Save public site** |
| Tip relay URL | `YOUR_TIP_API_URL` (no trailing slash) | **Save tip relay** |
| Tip relay token | exact `RELAY_TOKEN` from VPS `.env` | **Save tip relay** |
| Watch PulseChain | On | toggle |

After tip relay save, status should become something like:

**On · desk pulls from VPS · last sync …**

| Status / error | What to do |
|----------------|------------|
| Need both URL and token | Fill both, Save tip relay again |
| Relay DNS could not be found | Typo in URL / DNS not ready |
| Relay token rejected | Re-copy token from VPS `relay/.env` (no spaces/newlines) |
| HTTPS certificate failed | Caddy/domain mismatch; `curl` `/health` until it works |
| Timed out | `bash hetzner-relay.sh status` + firewall 80/443 |

With tip relay configured, local `:8788` stays off. Callers only hit the VPS.

---

## 8 · OBS overlay

1. OBS → **Sources** → **+** → **Browser**.
2. URL: `http://127.0.0.1:8787/overlay`
3. Width/height: match canvas (e.g. 1920×1080).
4. Desk must be running on the **same** PC as OBS.

On air: tips land in Ops **Inbox** → you click **Play**. Overlay does **not** auto-play on send.

---

## 9 · Go-live checklist (do these in order)

- [ ] Stream PC: `EMULATE_CHAIN=0`, `npm run dev` running
- [ ] Ops: Payment wallet saved, Watch PulseChain On
- [ ] VPS: `bash hetzner-relay.sh status` = running
- [ ] `curl -sS "https://YOUR_TIP_API_URL/health"` = OK
- [ ] Front `config.js` = that same HTTPS origin; Pages rebuilt
- [ ] Ops tip relay status = **On · desk pulls from VPS…**
- [ ] Open tip page → Network tab shows `/v1/assets` succeeding
- [ ] Send **one small real tip** on PulseChain → line appears in Ops inbox
- [ ] **Play** → line visible on OBS overlay
- [ ] Stream chat link = `YOUR_TIP_PAGE_URL` only (never `:8787`, never SSH, never raw VPS IP without HTTPS)

---

## 10 · What never goes where

| Thing | Never put on… |
|-------|----------------|
| Seed / private key | Anywhere except the wallet app |
| `RELAY_TOKEN` | Tip page, public GitHub, overlay URL, chat |
| `http://127.0.0.1:8787` | Public chat, DNS, Pages |
| Home / stream PC IP | Public configs |
| `.env` | Git commits |

Safe on tip page `config.js`: only the HTTPS relay origin.  
Safe for viewers: only `YOUR_TIP_PAGE_URL`.

---

## 11 · Local practice (no VPS, no money)

On stream PC `.env`:

```env
EMULATE_CHAIN=1
```

Restart `npm run dev`.

Tip page `config.js` for local:

```js
window.__PULSETEXT_API__ = "http://127.0.0.1:8788";
```

Serve the tip folder:

```bash
cd ../tip
npx serve -l 8080
```

Open `http://localhost:8080` and Ops. Switch back to `EMULATE_CHAIN=0` + VPS before real tips.

---

## 12 · Day-of commands

**Stream PC**

```bash
cd Free-Super-chat/host
npm run dev
# or production:
npm run build && npm start
```

**VPS**

```bash
cd /root/Free-Super-chat/host/relay
bash hetzner-relay.sh status
bash hetzner-relay.sh logs
bash hetzner-relay.sh restart
```

---

## 13 · Troubleshooting

**Tip page: API not set**  
`config.js` empty/wrong → set `__PULSETEXT_API__` → push → wait for Pages.

**Browser CORS errors**  
Ops **Website origin** must match the tip page origin. VPS `PAYER_ORIGIN` should match too.

**Paid on-chain but nothing in inbox**  
Watch PulseChain On; Payment wallet = exact payee; Ops relay **On**; check tx on [scan.pulsechain.com](https://scan.pulsechain.com/).

**Overlay blank**  
URL must be exactly `http://127.0.0.1:8787/overlay`; desk running; you must **Play** a line.

**Relay OK in curl but Ops offline**  
Desk only pulls while `npm run dev` / `npm start` is running on the stream PC.

**`hetzner-relay.sh install` says relay dir missing**  
Code is not at `/root/Free-Super-chat/host/relay`. Move/rename or set `RELAY_DIR=…`.

---

## Appendix — caller API (agents)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/health` | liveness |
| GET | `/v1/assets` | tip assets + treasury |
| POST | `/v1/deposit` | optional credit after transfer |
| POST | `/v1/line` | attach name + line (or tip-only) to tx |

Line commit in the payment tx:

`keccak256(utf8 "pulsetext.line.v1\0" + name + "\0" + text)` (`text` empty if tip-only)

- PLS: `data` = that 32-byte hash  
- ERC-20: append those 32 bytes after normal `transfer(treasury, amount)` calldata  

Then `POST /v1/line` with `txHash`, `fromAddress`, `name`, `text` (or `tipOnly: true`). No second signature.

More VPS notes: [`relay/README.md`](relay/README.md).

---

*Self-hosted only: each host runs their own desk + relay. There is no shared Free Super Chat tip cloud.*

