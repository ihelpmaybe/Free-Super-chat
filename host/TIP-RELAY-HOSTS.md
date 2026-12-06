# Tip relay hosts — pick one

Boot `relay/` only when you go live. Put **HTTPS** on `:443` → `127.0.0.1:8790`.  
Ops stays on the stream PC (`:8787` — never public).

Full desk wiring: [`README.md`](./README.md) · Relay package: [`relay/README.md`](./relay/README.md)

---

## Cloud VPS (public HTTPS, simplest for remote callers)

Create an Ubuntu **24.04** VM · attach SSH key · open **22 / 80 / 443** · then:

```bash
# on the VM
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git caddy
git clone https://github.com/ihelpmaybe/Free-Super-chat.git
cd Free-Super-chat/host/relay
cp .env.example .env   # set RELAY_TOKEN, PAYER_ORIGIN
npm install
sudo apt-get install -y caddy   # if not already
# Caddyfile: your.hostname { reverse_proxy 127.0.0.1:8790 }
bash hetzner-relay.sh install   # or: npm start behind systemd
```

No domain yet? Use `YOUR.IP.sslip.io` as the Caddy site name ([sslip.io](https://sslip.io/)).

| Provider | Start here | Notes |
|----------|------------|--------|
| [Hetzner Cloud](https://www.hetzner.com/cloud) | Create CX22+ · Ubuntu 24.04 | Worked example in [`README.md`](./README.md) §4–6 |
| [DigitalOcean](https://www.digitalocean.com/products/droplets) | Droplet · Ubuntu | Same Node + Caddy steps |
| [Linode / Akamai](https://www.linode.com/products/shared-cpu/) | Nanode · Ubuntu | Same |
| [Vultr](https://www.vultr.com/) | Cloud Compute · Ubuntu | Same |
| [OVHcloud](https://www.ovhcloud.com/en/public-cloud/) | VPS or Public Cloud | Same |
| [Oracle Cloud Free](https://www.oracle.com/cloud/free/) | Always Free ARM/AMD VM | Free tier; open 80/443 in **VCN security list** |
| [AWS Lightsail](https://aws.amazon.com/lightsail/) | Linux instance · Ubuntu | Open firewall in Lightsail networking |
| [Google Cloud e2-micro](https://cloud.google.com/free) | Free tier VM (region limits) | Open VPC firewall 80/443 |
| [Azure B1s](https://azure.microsoft.com/en-us/pricing/purchase-options/azure-account) | Student / free trial VM | NSG: allow 80/443 |
| [Contabo](https://contabo.com/en/vps/) | VPS · Ubuntu | Budget EU/US |
| [Netcup](https://www.netcup.com/en/server/vps) | VPS · Ubuntu | Budget EU |

Provider docs are enough for “create VM + SSH.” Relay install is always the block above.

---

## Raspberry Pi / home lab

| Piece | Link |
|-------|------|
| Pi imager | https://www.raspberrypi.com/software/ |
| Pi OS Lite (64-bit) | Flash → enable SSH → boot on LAN |
| Node 22 | https://nodejs.org/ or NodeSource (same curl as VPS) |

Same `git clone` … `host/relay` flow. For **public** callers from outside your house you still need one of:

- Domain/DNS → home IP + port forward **80/443** only (not 8790), or  
- [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) (no open ports), or  
- [Tailscale Funnel](https://tailscale.com/kb/1223/funnel) / [ngrok](https://ngrok.com/docs) for short shows

Ops/overlay stay on the stream PC. Pi only runs the tip relay (+ HTTPS or tunnel).

---

## Tunnels (Pi or laptop, no open firewall)

| Tool | Docs |
|------|------|
| Cloudflare Tunnel | https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/ |
| Tailscale Funnel | https://tailscale.com/kb/1223/funnel |
| ngrok | https://ngrok.com/docs/http/ |

Point the tunnel at `http://127.0.0.1:8790`. Put that `https://…` origin in `tip/config.js` and Ops → tip relay URL.

---

## After the box is up

1. `curl -sS https://YOUR_TIP_ORIGIN/health` → JSON OK  
2. `tip/config.js` → `window.__PULSETEXT_API__ = "https://YOUR_TIP_ORIGIN"`  
3. Ops → Settings → tip relay URL + token · Website origin = tip page origin  
4. OBS → `http://127.0.0.1:8787/overlay`

Show over? Stop the relay (and tunnel). Hub demo tip page can keep `__PULSETEXT_API__` empty.
