# ProofPulse Repository Instructions

ProofPulse is a prediction market primary-source evidence workbench supporting Delphi, Manifold Markets, Polymarket, and Custom Claims.

## Architecture & Security Boundaries
- **Public Web App (`/src`, `/server.ts`, `/index.html`)**: Never embed `DELPHI_API_ACCESS_KEY`, private wallet keys, or any Pollinations `sk_` developer key in frontend code.
- **Pollinations BYOP**: Visitors connect their own Pollen balance via `<polli-connect>` (`@pollinations/ui` on jsDelivr) and never paste raw `sk_` keys into inputs.
- **Local Delphi Submitter (`/agent`)**: All authenticated Delphi write actions (`POST /v1/submissions`, `POST /v1/terms/acceptance`) run strictly locally via `/agent/src/cli.ts` reading `agent/.env`.
- **License**: MIT (`LICENSE` at root).

## Skills Reference
Check `.github/skills/` for domain workflows:
- `evidence-miner` (`/evidence-miner`) for primary-source mining and SHA-256 dossier generation.
- `pollinations-byop` (`/pollinations-byop`) for Pollinations App Directory compliance checks.
