# Security

## Public faces

- Hub + tip page are static. Tip payments go through the viewer's wallet and your tip relay HTTPS origin in `tip/config.js`.
- Do not put seeds, private keys, or relay tokens in this repo.

## Host desk (`host/`)

- Ops and overlay are for the stream PC only (`127.0.0.1`). **Never expose port 8787 to the internet.**
- Use `host/.env.example` locally; keep real `.env` untracked.
- Tip relay token stays on the VPS / desk settings — not in git.

## Reporting

Open a private security advisory on this GitHub repo, or email the maintainer listed on the org profile.
