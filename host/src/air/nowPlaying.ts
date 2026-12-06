import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { spends } from "../db/schema.js";
import { openSpeech } from "../crypto/chatSeal.js";
import { formatUsdMicros } from "../pricing/tts.js";
import { getSetting, setSetting } from "../settings/store.js";

const NOW_KEY = "air_now_playing";

export type NowPlaying = {
  spendId: string;
  name: string;
  text: string;
  amountUsd: string;
  startedAt: number;
  /** Unix sec — overlay shows until this, then back to blank. */
  until: number;
};

/** Live cue stays in RAM — not sqlite. */
let cue: NowPlaying | null = null;

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

/** Wipe any old plaintext cue left in settings. */
export function forgetPersistedAirCue(): void {
  if (getSetting(NOW_KEY)) setSetting(NOW_KEY, "");
}

/** Host Play — replace whatever was on air. No queue, no backlog. */
export function setNowPlaying(spendId: string, holdSec = 12): NowPlaying {
  const msg = db.select().from(spends).where(eq(spends.id, spendId)).get();
  if (!msg) throw new Error("not found");
  const speech = openSpeech(msg.name, msg.text);

  const t = nowSec();
  cue = {
    spendId,
    name: speech.name,
    text: speech.text,
    amountUsd: formatUsdMicros(msg.amountUsdMicros),
    startedAt: t,
    until: t + Math.max(3, holdSec),
  };
  return cue;
}

/** Desk “Test” — sample line so overlay HTML/CSS can be previewed. */
export function setTestNowPlaying(holdSec = 10): NowPlaying {
  const t = nowSec();
  cue = {
    spendId: `test-${t}`,
    name: "Test Caller",
    text: "This is a test line — edit HTML/CSS in Customize overlay.",
    amountUsd: "4.20",
    startedAt: t,
    until: t + Math.max(3, holdSec),
  };
  return cue;
}

/** Active line or null. Expired → cleared so idle is truly blank. */
export function getNowPlaying(): NowPlaying | null {
  if (!cue?.spendId || !cue.until) {
    cue = null;
    return null;
  }
  if (cue.until <= nowSec()) {
    cue = null;
    return null;
  }
  return cue;
}

export function clearNowPlaying(): void {
  cue = null;
}
