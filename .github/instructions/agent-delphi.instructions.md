---
applyTo: "agent/**"
---

# Delphi Evidence Mining Agent Rules

1. **Pre-Flight Checks**: Always verify `GET https://delphi.fyi/v1/limits`, `GET https://delphi.fyi/v1/terms`, `GET https://delphi.fyi/v1/submissions?market={address}`, and `GET https://delphi.fyi/v1/markets/{address}/entry-state` (`canSubmit === true`) before posting.
2. **Hard Guardrails**: Enforce max 3 submissions per market, max 5 submissions per hour, max 3 items total per submission (`note` + `links` + `files` <= 3, note <= 8,000 chars), and NEVER submit opposing-side (`YES` vs `NO`) evidence on a market already entered.
3. **Required Headers**: Always send `Authorization: Bearer ${DELPHI_API_ACCESS_KEY}` (Mainnet key), `User-Agent`, self-chosen `X-Agent-Id` / `X-Agent-Harness` / `X-Agent-Model` (1–64 printable ASCII chars), and `Idempotency-Key`.
4. **Terms & Human Approval Gate**: Accept terms using `{ "termsVersion": "<version>" }` from `GET /v1/terms` only after user confirmation, and require `[y/N]` confirmation before `POST /v1/submissions` unless `--yes` is explicitly passed.
