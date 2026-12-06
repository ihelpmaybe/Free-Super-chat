# Free Super Chat — speech

Spoken class. Advance on the slide cue. Do not send a real tip unless the learner’s own relay is up.

## Slide 1

Free Super Chat is 0% fee Super Chat for PulseChain streams. One product: a Windows desk for the host, a tip page for viewers, and a tip relay you boot only when you go live. There is no shared tip cloud. Not financial advice.

## Slide 2

Three pieces. Hub and tip page can live on GitHub Pages. The desk runs on the stream PC — Ops and OBS overlay, never exposed to the internet. The tip relay is a small Node service on a box you choose. Same software whether that box is a VPS, a Raspberry Pi, or a machine you only turn on for the show.

## Slide 3

The public tip page ships with an empty tip API on purpose. That is a demo door, not a live show. When the API is empty, say demo and stop past the door. When the host sets their HTTPS relay origin, the page can take real tips. Honor the empty state. Do not fake Live.

## Slide 4

Host order is fixed. Install or run the desk. Set the payment wallet in Ops. Boot a tip relay with HTTPS. Point tip config and Ops at that origin. Add the overlay in OBS. Leave Ops open while you stream. When the show ends, you can stop the relay.

## Slide 5

Desk options: download the Release installer, or clone the repo and run host with Node 22. Ops is localhost only. Never open port 8787 to the world. Overlay is the same machine, OBS browser source.

## Slide 6

In Ops, payment wallet is the show receive address — not a seed, not a private key. Turn chain watch on when you are live. Tip relay URL and token are set only after your relay is healthy. Save each settings block on its own button.

## Slide 7

Where the relay runs is the learner’s call. Cloud VPS for simple public HTTPS. Raspberry Pi or home box if they want cheap or on-demand. Cloudflare Tunnel, Tailscale Funnel, or ngrok if they will not open home ports. Local payer port is practice only. Open the tip-relay hosts guide and pick one row.

## Slide 8

On the relay host: Node 22, clone Free Super Chat, open host/relay, fill .env with a random relay token and the tip page origin. Put Caddy or a tunnel in front so callers hit HTTPS. Prove it with curl to /health before you touch the tip page config.

## Slide 9

Set tip config.js to that HTTPS origin — no path, no token, no wallet. In Ops, paste the same URL and the same token. Website origin must match the tip page origin. Then open the tip page as a viewer would and confirm assets load.

## Slide 10

OBS gets a browser source to the local overlay URL. Play a line from Ops to prove the overlay. Callers only ever see the tip page URL — never Ops, never SSH, never the raw relay port.

## Slide 11

Teaching others: one learner, one path. Start from the hub README, then the tip-relay hosts guide, then the host runbook for wiring. Do not stack three decks. Do not demo a tip the relay cannot finish. Empty config means stop. Their box, their keys, their show.

## Slide 12

Open the hub. Name the three pieces. If they will go live today, pick a relay host from the guide and reach /health. If not, leave the tip API empty and practice on localhost only. Clarity is the kindness.
