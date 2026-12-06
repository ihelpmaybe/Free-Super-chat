import { createPublicClient, http, type PublicClient } from "viem";
import { pulsechain } from "viem/chains";
import { env } from "../config.js";

export const pulseClient: PublicClient = createPublicClient({
  chain: { ...pulsechain, id: env.CHAIN_ID },
  transport: http(env.RPC_URL, { timeout: 20_000, retryCount: 2 }),
});
