import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { app } from "./app.js";
import { env } from "./config.js";
import { purgeExpiredQuotes } from "./db.js";

const localPayer = resolve(process.cwd(), "payer");
const siblingPayer = resolve(process.cwd(), "../payer");
const payerDir = existsSync(resolve(localPayer, "index.html"))
  ? localPayer
  : existsSync(resolve(siblingPayer, "index.html"))
    ? siblingPayer
    : null;
const staticRoot = payerDir === localPayer ? "./payer" : payerDir === siblingPayer ? "../payer" : null;

if (staticRoot && payerDir) {
  app.get("/board", (c) => {
    const file = resolve(payerDir, "board.html");
    if (!existsSync(file)) return c.json({ error: "not found" }, 404);
    return c.html(readFileSync(file, "utf8"));
  });
  app.use("/*", serveStatic({ root: staticRoot }));
}

// Sweep unpaid tip bookings that never got a payment.
purgeExpiredQuotes();
setInterval(() => {
  try {
    purgeExpiredQuotes();
  } catch {
    /* ignore */
  }
}, 60_000);

serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  console.log(
    `PulseTEXT relay · http://${info.address}:${info.port}/ (tip page + public APIs)`,
  );
  console.log(`host pull · /v1/host/heartbeat · /v1/host/pending · /v1/host/ack`);
  if (payerDir) {
    console.log(`tip UI · ${payerDir}`);
  } else {
    console.log(
      "tip UI · not found (API-only); place payer/ beside relay or point __PULSETEXT_API__ here",
    );
  }
});
