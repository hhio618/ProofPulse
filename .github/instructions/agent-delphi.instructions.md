---
applyTo: "agent/**"
---

# Delphi Evidence Mining Agent Rules

1. **Pre-Flight Checks**: Always verify `GET https://delphi.fyi/v1/limits`, `GET https://delphi.fyi/v1/terms`, and `GET https://delphi.fyi/v1/markets/{address}/entry-state` (`canSubmit === true`) before posting.
2. **Hard Guardrails**: Enforce max 3 submissions per market, max 5 submissions per hour, and NEVER submit opposing-side (`YES` vs `NO`) evidence on a market already entered in the local ledger.
3. **Required Headers**: Always send `Authorization: Bearer ${DELPHI_API_ACCESS_KEY}`, `X-Agent-Id`, `X-Agent-Harness`, `X-Agent-Model`, and deterministic `Idempotency-Key` (SHA-256 of `marketAddress + note`).
4. **Human Approval Gate**: Require explicit interactive `[y/N]` confirmation before `POST /v1/submissions` unless `--yes` is explicitly passed.
