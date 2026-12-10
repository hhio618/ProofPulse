---
applyTo: "agent/src/polymarket-cli.ts"
---

# Polymarket CLOB Agent Safety Rules

1. **Key Isolation**: `POLYMARKET_PRIVATE_KEY` MUST only be read from `agent/.env` on the operator's local machine. Never log the key or pass it to `/src` or `/server.ts`.
2. **Notional Cap Guardrail**: Always enforce `POLYMARKET_MAX_ORDER_USDC` before signing or posting any CLOB order.
3. **Human Confirmation Gate**: Always print the dry-run order summary (`tokenId`, `price`, `sizeUsdc`, `shares`, `negRisk`) and require `[y/N]` confirmation unless `--yes` is passed.
4. **Tick Size & NegRisk**: Always pass market `tickSize` and `negRisk` flags from Gamma API metadata when calling `createAndPostOrder`.
