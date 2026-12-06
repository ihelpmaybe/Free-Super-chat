# Host public tip path

**Production (right way):** each host runs their own VPS tip relay. The stream PC never accepts inbound tip traffic.

```text
Callers     →  tip UI (GitHub Pages / your site)
            →  HTTPS →  host VPS (relay/)  quote / pay / submit
Stream PC   →  outbound only →  heartbeat + pull + ack
Stream PC   →  PulseChain verify →  local /ops inbox
```

PulseTEXT does **not** operate shared tip infrastructure.

**Full go-live (Hetzner example + install + HTTPS + desk wiring):**  
[`relay/README.md`](../relay/README.md)

Short version on the VPS:

```bash
cd relay && cp .env.example .env   # set RELAY_TOKEN
npm install && npm start
# TLS (Caddy/nginx/Cloudflare) in front of PORT (default 8790)
```

On the stream PC `/ops` → Settings:

1. **Tip relay URL** (HTTPS origin of the VPS)
2. **Tip relay token** (= `RELAY_TOKEN`)
3. **Website origin** if the tip UI is on another domain (e.g. GitHub Pages)

Never expose `:8787` (Ops / overlay).

Tip UI bundle for static hosts: from repo root run `npm run payer:pages`.
