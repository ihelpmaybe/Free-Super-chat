import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { deskGate } from "../auth/opsGate.js";
import { getChainWatchStatus } from "../chain/watch.js";
import { env } from "../config.js";
import {
  getTreasuryAddress,
  isTreasuryReady,
} from "../settings/store.js";
import { registerDepositRoutes } from "./depositRoutes.js";
import { isOverlayDocument, OVERLAY_CSP, registerOverlayRoutes } from "./overlayRoutes.js";
import { registerPayeeRoutes } from "./payeeRoutes.js";
import { registerSettingsRoutes } from "./settingsRoutes.js";

export const app = new Hono();

app.use("*", deskGate);

app.get("/ops/login", (c) => c.redirect("/ops"));
app.post("/ops/login", (c) => c.redirect("/ops"));
app.get("/ops/logout", (c) => c.redirect("/ops"));
app.post("/ops/logout", (c) => c.json({ ok: true }));

app.get("/health", (c) =>
  c.json({
    ok: true,
    chainId: env.CHAIN_ID,
    treasury: getTreasuryAddress(),
    treasuryReady: isTreasuryReady(),
    emulate: env.EMULATE_CHAIN,
    chainWatch: getChainWatchStatus(),
  }),
);

registerPayeeRoutes(app);
registerSettingsRoutes(app);
registerOverlayRoutes(app);
registerDepositRoutes(app);

app.use("/*", async (c, next) => {
  await next();
  const path = c.req.path;
  if (
    path.endsWith(".js") ||
    path.endsWith(".html") ||
    path === "/" ||
    path === "/ops" ||
    path === "/ops/login" ||
    path === "/overlay" ||
    path === "/obs" ||
    path === "/board" ||
    path === "/leaderboard"
  ) {
    c.header("Cache-Control", "no-store, no-cache, must-revalidate");
    c.header("Pragma", "no-cache");
  }
  if (isOverlayDocument(path)) {
    c.header("Content-Security-Policy", OVERLAY_CSP);
    c.header("X-Content-Type-Options", "nosniff");
  }
});

app.use("/*", serveStatic({ root: "./public" }));
app.get("/", serveStatic({ path: "./public/index.html" }));
app.get("/ops", serveStatic({ path: "./public/ops.html" }));
app.get("/overlay", serveStatic({ path: "./public/overlay.html" }));
app.get("/obs", serveStatic({ path: "./public/overlay.html" }));
app.get("/board", serveStatic({ path: "./public/board.html" }));
app.get("/leaderboard", serveStatic({ path: "./public/board.html" }));

