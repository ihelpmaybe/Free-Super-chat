# Free Super Chat — tip relay

Host-owned public tip front door. Runs on **your** box (VPS, Pi, home) — not the stream PC.  
**Provider links + install cheat-sheet:** [`../TIP-RELAY-HOSTS.md`](../TIP-RELAY-HOSTS.md)

No shared tip cloud. Each host runs desk + relay when they go live.

```text
Callers     →  GitHub Pages / your site (tip UI)
            →  HTTPS →  this relay (quote / pay / submit)
Stream PC   →  outbound only →  heartbeat + pull + ack
Stream PC   →  PulseChain verify →  local /ops inbox
```

Never expose desk port `:8787` (Ops / overlay).

---

## A · Create a VPS (Hetzner Cloud example)

Other providers work the same idea: Ubuntu 24.04, public IPv4, small shared CPU.

1. Sign up at [Hetzner Cloud](https://console.hetzner.cloud) and verify the account (phone in `+` country-code format, e.g. US `+1…`).
2. Open your project dashboard (e.g. **Default**).
3. Click **Create Resource** (or **+ CREATE SERVER** on the project card).
4. Choose **Server**.
5. Select:
   - Image: **Ubuntu 24.04**
   - Type: smallest shared plan (e.g. **CX 23**)
   - Location: any region you prefer
   - Networking: **IPv4** (and IPv6 if offered)
6. **SSH keys** — add a key, **or** set a root password and save it. Do not skip this.
   - On your PC (PowerShell / terminal), create a key if you don’t have one:
     ```bash
     ssh-keygen -t ed25519 -C "pulsetext-hetzner" -f ~/.ssh/pulsetext_hetzner
     ```
     Empty passphrase is OK for a dedicated VPS key on a locked PC.
   - Copy the **public** key file (`.pub`) into Hetzner → **Add an SSH key**:
     ```bash
     # Windows PowerShell
     Get-Content $env:USERPROFILE\.ssh\pulsetext_hetzner.pub | Set-Clipboard
     # macOS / Linux
     cat ~/.ssh/pulsetext_hetzner.pub | pbcopy   # or xclip / wl-copy
     ```
   - Paste must be **one long line** starting with `ssh-ed25519` (or `ssh-rsa`).  
     Do **not** paste the `SHA256:…` fingerprint from `ssh-keygen` output — that is not the key.  
     Never paste or upload the private file (no `.pub`).
   - Name it (e.g. `pulsetext-hetzner`), add it, and **select it** for this server.
7. Click **Create & Buy now**.
8. Wait until the server is running. Copy the public **IPv4**.

SSH in later with:

```bash
# Windows (if you used the path above)
ssh -i $env:USERPROFILE\.ssh\pulsetext_hetzner root@YOUR.SERVER.IP
# macOS / Linux
ssh -i ~/.ssh/pulsetext_hetzner root@YOUR.SERVER.IP
```

Optional: enable **Two-factor authentication** on the Hetzner account.

---

## B · Install the relay on the VPS

SSH in (replace IP). If you used a named key file:

```bash
ssh -i ~/.ssh/pulsetext_hetzner root@YOUR.SERVER.IP
```

Or, if that key is your default / agent-loaded:

```bash
ssh root@YOUR.SERVER.IP
```

Install Node.js 22+ (NodeSource example):

```bash
apt-get update
apt-get install -y ca-certificates curl
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs git
node -v
```

Get the code onto the box (pick one):

```bash
# Option 1 — clone Free Super Chat monorepo
git clone https://github.com/ihelpmaybe/Free-Super-chat.git
cd Free-Super-chat/host/relay

# Option 2 — upload only the host/relay/ folder (scp/sftp), then:
cd relay
```

Configure:

```bash
cp .env.example .env
nano .env   # or use any editor
```

Set at least:

```env
PORT=8790
HOST=127.0.0.1
RELAY_TOKEN=   # run: openssl rand -hex 32
DATABASE_PATH=./data/relay.sqlite
# If tip UI is on GitHub Pages:
PAYER_ORIGIN=https://YOURUSER.github.io
```

`HOST=127.0.0.1` when Caddy/nginx terminates TLS on this box. Use `0.0.0.0` only if something else on the same private network must reach `:8790` directly.

Start the recommended production service (after `.env` exists):

```bash
bash hetzner-relay.sh install
```

This installs dependencies, creates the `pulsetext-relay` systemd service,
starts it now, and starts it again automatically after VPS reboots.
---

## C · HTTPS in front of the relay

Relay should listen on **localhost only** (`HOST=127.0.0.1` in `.env`). Put Caddy/nginx on `:80`/`:443`.

### With your own domain

Point a DNS **A** record (e.g. `tips.yourdomain.com`) at the VPS IPv4.

**Caddy** (auto HTTPS) example `/etc/caddy/Caddyfile`:

```text
tips.yourdomain.com {
  reverse_proxy 127.0.0.1:8790
}
```

```bash
apt-get install -y caddy
systemctl enable --now caddy
systemctl reload caddy
```

### No domain yet (test with sslip.io)

`YOUR.IP.sslip.io` resolves to that IP. Example for `203.0.113.10`:

```text
203.0.113.10.sslip.io {
  reverse_proxy 127.0.0.1:8790
}
```

Tip API origin becomes `https://203.0.113.10.sslip.io`. Swap to a real domain later the same way.

Also open the firewall (SSH + HTTP/HTTPS only):

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
```

nginx or Cloudflare proxy in front of `:8790` also works. Callers must use **HTTPS**.

Keep the relay up with the helper (preferred over bare `npm start`):

```bash
bash hetzner-relay.sh install   # systemd unit
bash hetzner-relay.sh status
bash hetzner-relay.sh logs
```
---

## D · Wire tip page + stream PC desk

1. Tip UI (GitHub Pages `config.js` or meta):
   ```js
   window.__PULSETEXT_API__ = "https://tips.yourdomain.com";
   ```
2. Stream PC `/ops` → **Settings**:
   - **Tip relay URL** = `https://tips.yourdomain.com`
   - **Tip relay token** = same `RELAY_TOKEN` as the VPS `.env`
   - **Website origin** = tip UI origin (e.g. `https://YOURUSER.github.io`)
   - **Public tip URL** = tip UI URL (optional snippets)
3. Save. In Settings, wait for **“On · desk pulls from VPS · last sync …”**.
   - **Relay DNS could not be found** → check the saved relay URL.
   - **Relay token rejected** → paste the `RELAY_TOKEN` from this VPS again.
   - **Relay cannot be reached / HTTPS certificate failed / timed out** → run
     `bash hetzner-relay.sh status` and `bash hetzner-relay.sh logs` on the VPS.
   Local tip port stays off while relay is configured.
4. Paste show wallet; turn on **Watch PulseChain**.

Bundle tip UI for Pages anytime from the main repo: `npm run payer:pages` → upload `dist/payer-pages/`.

---

## Security

- Relay cannot mark tips `verified` — only the desk, after on-chain checks
- Protect `RELAY_TOKEN`; rotate if leaked
- VPS IP is a datacenter address (not your home). The VPS provider still knows the account that pays for the box.
