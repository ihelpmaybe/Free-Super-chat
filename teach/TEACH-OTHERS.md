# How to teach Free Super Chat

Short rules for instructors. Use with [COURSE.md](./COURSE.md) + [SPEECH.md](./SPEECH.md) + the PPTX.

## Before class

- [ ] Open hub + tip demo (empty API).  
- [ ] Have [TIP-RELAY-HOSTS.md](../host/TIP-RELAY-HOSTS.md) ready.  
- [ ] Know whether today’s lab is **localhost practice** or **real relay**.  
- [ ] Never use the learner’s seed phrase. Payment address only.

## During class

1. **One path** — hub README → hosts guide → host runbook. No tour of unrelated apps.  
2. **Honesty first** — empty tip API = demo. Say it out loud.  
3. **Advance on the speech** — do not invent yield, prices, or a shared tip server.  
4. **No fake tip** — if `/health` is not green, stop before confirm.  
5. **One learner’s box** — they pick VPS / Pi / tunnel; you do not pick for status.

## After class

Learner should be able to repeat: three pieces · Ops never public · relay optional until live · tip URL only in chat.

## Failure modes (say these)

| Smell | Say |
|-------|-----|
| Tip page “Failed to fetch” on hub demo | Expected with empty API — demo door. |
| Asking to open :8787 publicly | Hard no. |
| Merging with Just The Tip | Different product. |
| Teaching from an old PulseTEXT-only clone | Use Free-Super-chat monorepo. |
