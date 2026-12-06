/** Built-in overlay card markup — shown in Customize and used when html is blank. */
export const DEFAULT_OVERLAY_HTML = `<p id="name" class="name">{{name}}</p>
<p id="line" class="line">{{text}}</p>
<p id="meta" class="meta">{{amount}}</p>`;

/** Card anchor on the OBS canvas (3×3). */
export const OVERLAY_POSITIONS = [
  "bottom",
  "bottom-left",
  "bottom-right",
  "center",
  "center-left",
  "center-right",
  "top",
  "top-left",
  "top-right",
] as const;

export type OverlayPos = (typeof OVERLAY_POSITIONS)[number];

export function normalizeOverlayPos(raw: unknown): OverlayPos {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  // Legacy aliases from earlier desk builds
  if (v === "left") return "center-left";
  if (v === "right") return "center-right";
  return (OVERLAY_POSITIONS as readonly string[]).includes(v)
    ? (v as OverlayPos)
    : "bottom";
}

/**
 * Always injected by the overlay shell so Custom CSS edits can’t break desk position.
 * Flex + !important: CSS grid `place-items` failed because the auto row shrank to the card.
 * Classes: html.pos-{value}
 */
export const OVERLAY_POS_CSS = `#stage {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  position: fixed !important;
  inset: 0 !important;
  box-sizing: border-box !important;
  pointer-events: none !important;
  background: transparent !important;
}

html.pos-bottom #stage {
  align-items: flex-end !important;
  justify-content: center !important;
  padding: 0 4vw 8vh !important;
}

html.pos-bottom-left #stage {
  align-items: flex-end !important;
  justify-content: flex-start !important;
  padding: 0 0 8vh 4vw !important;
}

html.pos-bottom-right #stage {
  align-items: flex-end !important;
  justify-content: flex-end !important;
  padding: 0 4vw 8vh 0 !important;
}

html.pos-center #stage {
  align-items: center !important;
  justify-content: center !important;
  padding: 4vh 4vw !important;
}

html.pos-center-left #stage {
  align-items: center !important;
  justify-content: flex-start !important;
  padding: 0 0 0 4vw !important;
}

html.pos-center-right #stage {
  align-items: center !important;
  justify-content: flex-end !important;
  padding: 0 4vw 0 0 !important;
}

html.pos-top #stage {
  align-items: flex-start !important;
  justify-content: center !important;
  padding: 8vh 4vw 0 !important;
}

html.pos-top-left #stage {
  align-items: flex-start !important;
  justify-content: flex-start !important;
  padding: 8vh 0 0 4vw !important;
}

html.pos-top-right #stage {
  align-items: flex-start !important;
  justify-content: flex-end !important;
  padding: 8vh 4vw 0 0 !important;
}`;

/** Built-in overlay stylesheet — shown in Customize and used when css is blank. */
export const DEFAULT_OVERLAY_CSS = `:root {
  --ink: #f2efe8;
  --accent: #ff3b5c;
  --bg: #1a1c20;
  --panel: rgba(12, 14, 18, 0.94);
  --font-display: "Segoe UI", system-ui, sans-serif;
  color-scheme: dark;
}

html,
body {
  margin: 0 !important;
  padding: 0 !important;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: transparent !important;
  background-color: rgba(0, 0, 0, 0) !important;
  color: var(--ink);
  font-family: var(--font-display);
}

html:not(.clear),
html:not(.clear) body {
  background: var(--bg) !important;
  background-color: #1a1c20 !important;
}

html.clear,
html.clear body {
  background: transparent !important;
  background-color: rgba(0, 0, 0, 0) !important;
}

#stage {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0 4vw 8vh;
  pointer-events: none;
  background: transparent;
  box-sizing: border-box;
}

html.pos-bottom #stage {
  align-items: flex-end;
  justify-content: center;
  padding: 0 4vw 8vh;
}

html.pos-bottom-left #stage {
  align-items: flex-end;
  justify-content: flex-start;
  padding: 0 0 8vh 4vw;
}

html.pos-bottom-right #stage {
  align-items: flex-end;
  justify-content: flex-end;
  padding: 0 4vw 8vh 0;
}

html.pos-center #stage {
  align-items: center;
  justify-content: center;
  padding: 4vh 4vw;
}

html.pos-center-left #stage {
  align-items: center;
  justify-content: flex-start;
  padding: 0 0 0 4vw;
}

html.pos-center-right #stage {
  align-items: center;
  justify-content: flex-end;
  padding: 0 4vw 0 0;
}

html.pos-top #stage {
  align-items: flex-start;
  justify-content: center;
  padding: 8vh 4vw 0;
}

html.pos-top-left #stage {
  align-items: flex-start;
  justify-content: flex-start;
  padding: 8vh 0 0 4vw;
}

html.pos-top-right #stage {
  align-items: flex-start;
  justify-content: flex-end;
  padding: 8vh 4vw 0 0;
}

.card {
  display: none;
  width: min(920px, 92vw);
  background: var(--panel);
  border: 2px solid rgba(255, 59, 92, 0.55);
  border-radius: 18px;
  padding: 1.25rem 1.5rem 1.4rem;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
  opacity: 0;
  transform: translateY(28px) scale(0.98);
  transition:
    opacity 280ms ease,
    transform 380ms cubic-bezier(0.2, 0.9, 0.2, 1);
}

.card.is-on {
  display: block;
  opacity: 1;
  transform: translateY(0) scale(1);
}

.card.is-out {
  display: block;
  opacity: 0;
  transform: translateY(16px) scale(0.99);
}

.name {
  margin: 0 0 0.35rem;
  font-size: clamp(1.6rem, 3.4vw, 2.4rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  color: var(--accent);
  line-height: 1.1;
}

.line {
  margin: 0;
  font-size: clamp(1.35rem, 2.8vw, 2rem);
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.25;
  white-space: pre-wrap;
}

.meta {
  margin-top: 0.65rem;
  font-size: clamp(1.15rem, 2.4vw, 1.65rem);
  font-weight: 700;
  opacity: 0.85;
  font-variant-numeric: tabular-nums;
}`;
