# Free Super Chat — course

End-to-end class for hosts and for people who will **teach** hosts.  
Not financial advice. No shared tip cloud.

**Mascot:** none yet — listed on the board mascot **need** roster until you supply art.

| Artifact | What |
|----------|------|
| [free-super-chat.pptx](./free-super-chat.pptx) | Slideshow (also opens in Google Slides) |
| [SPEECH.md](./SPEECH.md) | Spoken walkthrough — advance on each slide |
| [TEACH-OTHERS.md](./TEACH-OTHERS.md) | How to teach this class |
| [GOOGLE-SLIDES.md](./GOOGLE-SLIDES.md) | Import the deck into Google Slides |
| [../README.md](../README.md) | Product + download |
| [../host/TIP-RELAY-HOSTS.md](../host/TIP-RELAY-HOSTS.md) | VPS / Pi / tunnel links |
| [../host/README.md](../host/README.md) | Full desk → OBS runbook |

## Class length

~25–40 minutes + lab. One learner (or one cohort on the same step). Do not skip the honesty slide (empty tip API = demo).

## Outcomes

Learner can:

1. Name the three pieces (hub/tip · desk · relay).  
2. Install or run the desk without exposing Ops.  
3. Pick a relay host from the guide and reach `/health` over HTTPS (or stay on localhost practice).  
4. Wire `config.js` + Ops only when the relay is real.  
5. Add the OBS overlay and share only the tip URL.

## Session plan

| # | Block | Material |
|---|--------|----------|
| 1 | Show the hub · name three pieces | Slides 1–3 |
| 2 | Host order · desk · Ops | Slides 4–6 · live Ops if possible |
| 3 | Relay host choice · install | Slides 7–8 · [TIP-RELAY-HOSTS](../host/TIP-RELAY-HOSTS.md) |
| 4 | Wire · OBS · teach rule | Slides 9–12 · [TEACH-OTHERS](./TEACH-OTHERS.md) |
| 5 | Lab | Their box · `/health` or localhost practice |

## Rebuild the PPTX (maintainers)

```bash
cd presentations
python build_free_super_chat_deck.py
python cues_from_speeches.py
```

Copies into this `teach/` folder automatically.
