# Security

## Public faces

- Hub + tip page are static. The hub tip page ships with an empty tip API until each host sets `tip/config.js` to **their** tip relay HTTPS origin (relay is optional and only needed while live).
- Tip payments go through the viewer's wallet and that host's relay — there is no shared tip cloud.
- Do not put seeds, private keys, or relay tokens in this repo.

## Host desk (`host/`)

- Ops and overlay are for the stream PC only (`127.0.0.1`). **Never expose port 8787 to the internet.**
- Use `host/.env.example` locally; keep real `.env` untracked.
- Tip relay token stays on the VPS / desk settings — not in git.

## Reporting

Open a private security advisory on this GitHub repo, or email the maintainer listed on the org profile.
