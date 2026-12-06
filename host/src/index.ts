import { serve } from "@hono/node-server";
import { forgetPersistedAirCue } from "./air/nowPlaying.js";
import {
  adoptLegacyOpsSecret,
  logOpsLock,
  setDeskPayerOrigins,
} from "./auth/opsGate.js";
import { syncChainWatcher } from "./chain/watch.js";
import { syncTipRelay } from "./relay/sync.js";
import { resealChatsWithSecret, sealLegacyChats } from "./crypto/chatSeal.js";
import { env } from "./config.js";
import { app } from "./routes/api.js";
import { payerApp } from "./routes/payerPublic.js";
import {
  OPS_SECRET_SETTING_KEY,
  deleteSetting,
  getPayerOriginSetting,
  getSetting,
  getTreasuryAddress,
  isTipRelayConfigured,
  migrateSealedSettingSecrets,
  sealLegacySettingSecrets,
} from "./settings/store.js";

const legacyOpsSecret = (getSetting(OPS_SECRET_SETTING_KEY) ?? "").trim();
adoptLegacyOpsSecret(legacyOpsSecret);
setDeskPayerOrigins(getPayerOriginSetting());

const envSecret = env.OPS_SECRET.trim();
if (envSecret && legacyOpsSecret) {
  if (legacyOpsSecret !== envSecret) {
    const chats = resealChatsWithSecret(legacyOpsSecret, envSecret);
    const keys = migrateSealedSettingSecrets(legacyOpsSecret, envSecret);
    if (chats || keys) {
      console.log(`resealed with OPS_SECRET · ${chats} chat rows · ${keys} keys`);
    }
  }
  deleteSetting(OPS_SECRET_SETTING_KEY);
}

serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  console.log(
    `PulseTEXT desk on http://${info.address}:${info.port} (PulseChain ${env.CHAIN_ID})`,
  );
  console.log(`treasury ${getTreasuryAddress()}`);
  console.log(
    env.EMULATE_CHAIN
      ? `EMULATE_CHAIN on — localhost demo · http://127.0.0.1:${info.port}/`
      : `live PulseChain · payer APIs on PAYER_PORT`,
  );
  if (env.PAYER_PORT > 0 && !isTipRelayConfigured()) {
    serve(
      { fetch: payerApp.fetch, port: env.PAYER_PORT, hostname: env.PAYER_HOST },
      (payerInfo) => {
        console.log(
          `payer public · http://${payerInfo.address}:${payerInfo.port}/ (tip page + APIs only)`,
        );
      },
    );
  } else if (isTipRelayConfigured()) {
    console.log(
      "payer public · off (tip relay configured — callers use host VPS, not this PC)",
    );
  }
  logOpsLock();
  forgetPersistedAirCue();
  const sealed = sealLegacyChats();
  if (sealed.spends || sealed.examples) {
      console.log(`chats sealed · ${sealed.spends} lines · ${sealed.examples} legacy rows`);
  }
  const keyed = sealLegacySettingSecrets();
  if (keyed) {
    console.log(`api keys sealed · ${keyed}`);
  }
  const watch = syncChainWatcher();
  console.log(
    watch.enabled
      ? `chain watch on → ${env.RPC_URL}`
      : `chain watch off — enable in /ops Settings`,
  );
  const relay = syncTipRelay();
  if (relay.configured) {
    console.log(`tip relay pull · configured`);
  }
});
