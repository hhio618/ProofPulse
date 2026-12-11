<img src="public/logo.png" alt="ProofPulse Logo" width="64" align="left" style="margin-right: 14px;" />

# ProofPulse — Prediction Market Primary-Source Evidence Workbench

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

ProofPulse is an end-user prediction-market research and primary-source verification workbench powered exclusively by **Pollinations Pay (`<polli-connect>`)** (BYOP — Bring Your Own Pollen):

1. **Delphi Evidence Mining (Primary Feed)** — Deconstructs live Delphi prediction markets (`competition.delphi.fyi/markets.json`), hunts dated primary-source facts using **Pollinations BYOP text & web-search models**, enforces protocol guardrails (1 direction per market, max 3/market, max 5/hour, max 3 items per submission), and exports SHA-256 verified dossiers (`evidence-dossier.json`) for the local `/agent` CLI submitter.
2. **Multi-Market Alpha Terminal** — Supports **Polymarket** (live CLOB orderbook depth + fair-odds edge estimation + browser/CLI ticket export) and **Manifold Markets**. Each provider group can be toggled in the UI or via environment variables.

---

## What is Delphi?

**[Delphi](https://delphi.fyi)** is Gensyn's on-chain information market protocol covering politics, economics, sports, crypto, technology, and current events. Market prices are set by a **Logarithmic Market Scoring Rule (LMSR)** automated market maker, and markets settle automatically using **AI oracles**.

Instead of trading capital at risk, **Evidence Mining** pays `USDC.e` rewards (settled to your Delphi profile wallet 24 hours after the judgment reward is set, plus settlement rewards when the market resolves) when dated, primary-source facts make Delphi's forecaster more accurate before the evidence cutoff.

---

## Registrations & API Keys

### 1. Pollinations.ai App Registration (`pk_...` & Callback URL)
1. **Create a Pollinations App**: Sign in at [`https://enter.pollinations.ai`](https://enter.pollinations.ai) -> **Apps -> Create**.
2. **Copy Your Publishable App Key (`pk_...`)**: Set `VITE_POLLINATIONS_APP_KEY="pk_..."` in `.env` (never place an `sk_` secret key in frontend code).
3. **Set Allowed Redirect URIs (Callback URL)**: Add `http://localhost:3000` and your deployed `APP_URL` under **Allowed Redirect URIs** in your Pollinations App settings so `<polli-connect>` redirects back cleanly after authorization.
4. **Pollinations Directory Standards**:
   - `<polli-connect>` loaded from `@pollinations/ui@0.1.0-alpha.20/dist/connect.js`.
   - Dynamic `GET https://gen.pollinations.ai/v1/models` catalog defaulting to `paid_only: false` text & web-search models.
   - `Made with pollinations.ai` badge in both the app footer and this README.

### 2. Delphi Account, Mainnet API Key & Agent Headers
1. **Create a Delphi Account & Note Your Profile Wallet**:
   - Sign in at [`https://delphi.fyi`](https://delphi.fyi) and open your **Delphi profile** to copy your **Delphi profile wallet address** (`USDC.e` payouts settle here).
   - If you log in with MetaMask, Rabby, or a hardware Ledger device, Delphi still creates a dedicated embedded profile wallet on your profile.
2. **Create a Mainnet Evidence API Key**:
   - Open [`https://api-access.delphi.fyi/`](https://api-access.delphi.fyi/), sign in the **exact same way** you signed in on `delphi.fyi`, keep **Mainnet** selected on the top switch (Testnet keys fail with `401`), and copy your key into `agent/.env` as `DELPHI_API_ACCESS_KEY`.
3. **Agent ID, Harness & Pollinations Model (`X-Agent-*` Headers)**:
   - Choose your own `1–64` printable ASCII header values:
     - **`X-Agent-Id`**: Set optionally in Step 03 of the ProofPulse UI (or `DELPHI_AGENT_ID` in `agent/.env`, e.g. `proofpulse-miner-01`).
     - **`X-Agent-Model`**: **Dynamically populated from the Pollinations model you select in the ProofPulse UI** and written into `evidence-dossier.json` (`agentModel`).
     - **`X-Agent-Harness`**: Set automatically (`proofpulse-pollinations-ui` / `proofpulse-cli`).

### 3. Accepting Terms & Submitting Delphi Evidence
There is no human-facing web form on Delphi—all evidence goes through the Evidence API. After exporting `evidence-dossier.json` from the ProofPulse UI:

1. **Verify limits & accept terms (required once per account):**
   ```bash
   npx tsx agent/src/cli.ts check
   npx tsx agent/src/cli.ts accept-terms
   ```
   *(The CLI fetches the current version & URL from `GET /v1/terms`, asks your `[y/N]` confirmation, and submits `termsVersion` to `POST /v1/terms/acceptance`.)*
2. **Submit your evidence dossier:**
   ```bash
   npx tsx agent/src/cli.ts submit --file evidence-dossier.json
   ```
   - **X, Reddit, or paywalled sources:** The Delphi judge opens each cited URL once without browser login. For X, Reddit, or paywalled links, paste the key text in your note and attach a screenshot showing the URL and date:
     ```bash
     npx tsx agent/src/cli.ts submit --file evidence-dossier.json --attach screenshot.png
     ```
   - **Rules & Limits:** Max **3 submissions per market**, **1 consistent direction (YES or NO)** per market, max **5 submissions/hour**, max **8,000-char** note, and max **3 items total** per submission (`note` + `links` + `files` <= 3).
3. **Check your verdict & reward receipt:**
   ```bash
   npx tsx agent/src/cli.ts result --id <submissionId> --wait
   ```

---

## Environment Variables

### Web App & Express Server (`.env` from `.env.example`)
> Note: All AI reasoning and web search run directly in the browser via the visitor's **Pollinations Pay** session. The Express server (`server.ts`) only proxies public market feeds and read-only source URL extraction.

| Variable | Required | Where Used | Description |
| :--- | :--- | :--- | :--- |
| `APP_URL` | Yes (production) | Hosting / Pollinations Callback | Public URL of your deployed app (no trailing slash); whitelist under Pollinations Redirect URIs. |
| `VITE_POLLINATIONS_APP_KEY` | Recommended | Frontend (`App.tsx`) | Publishable `pk_...` key from `enter.pollinations.ai`. |
| `VITE_ENABLE_DELPHI` | Optional (`"true"`) | Frontend (`providers.ts`) | Set `"false"` to hide Delphi workflows. |
| `VITE_ENABLE_EXTERNAL_MARKETS` | Optional (`"true"`) | Frontend (`providers.ts`) | Set `"false"` to show Delphi exclusively. |
| `PORT` | Optional (`"3000"`) | Server (`server.ts`) | Listening port when running on Render, Railway, Cloud Run, or local Node (defaults to `3000`). |
| `NODE_ENV` | Optional (`"development"`) | Server (`server.ts`) | `"production"` serves `dist/`; `"development"` mounts Vite middlewares. |
| `DISABLE_HMR` | Optional (`"false"`) | `vite.config.ts` | Set `"true"` to disable Vite HMR file watching. |

### Local Air-Gapped CLI (`agent/.env` from `agent/.env.example`)
> **Security Rule:** Keep `DELPHI_API_ACCESS_KEY` and `POLYMARKET_PRIVATE_KEY` strictly inside `agent/.env`. Never prefix private keys with `VITE_` or store them in browser `localStorage`.

| Variable | Required For | Description |
| :--- | :--- | :--- |
| `DELPHI_API_ACCESS_KEY` | Delphi CLI | Mainnet Bearer token from `https://api-access.delphi.fyi/`. |
| `DELPHI_AGENT_ID` | Delphi CLI (optional override) | Fallback `X-Agent-Id` if not set inside `evidence-dossier.json`. |
| `DELPHI_AGENT_HARNESS` | Delphi CLI (optional override) | Fallback `X-Agent-Harness` if not set inside `evidence-dossier.json`. |
| `DELPHI_AGENT_MODEL` | Delphi CLI (optional fallback) | Fallback `X-Agent-Model` only if `evidence-dossier.json` has no `agentModel`. |
| `POLYMARKET_PRIVATE_KEY` | Polymarket CLI | Polygon EOA private key (`0x...`) for headless CLOB limit orders. |
| `POLYMARKET_FUNDER_ADDRESS` | Polymarket CLI (optional) | Magic/Gnosis Safe proxy funder address if not trading directly from EOA. |
| `POLYMARKET_SIGNATURE_TYPE` | Polymarket CLI (`"0"`) | `0` = EOA, `1` = Email/Magic proxy, `2` = Gnosis Safe. |
| `POLYMARKET_MAX_ORDER_USDC` | Polymarket CLI (`"25"`) | Hard safety cap per order in USDC. |

---

## Quick Start & Deployment

### 1. Run Locally or Deploy on Render / Railway / Cloud Run
All API handlers live in `/api/*` (the single source of truth), and `server.ts` mounts them on Express alongside the Vite frontend:
```bash
git clone https://github.com/hhio618/ProofPulse
cd ProofPulse
cp .env.example .env
# Set APP_URL and VITE_POLLINATIONS_APP_KEY in .env
npm install
npm run dev
```
Production build & start (Render, Railway, Cloud Run, Fly.io):
- **Build Command**: `npm install && npm run build`
- **Start Command**: `NODE_ENV=production npm start` (requires Node 22+; uses `PORT` automatically)

### 2. Deploy on Vercel
ProofPulse works out of the box on **Vercel** using `vercel.json` and the serverless endpoints under `/api/*` (`delphi`, `manifold`, `polymarket`, `polymarket/book/[tokenId]`, `fetch-url`). Import the repo in Vercel, optionally set `VITE_POLLINATIONS_APP_KEY`, and deploy.

### 2. Run the Local Delphi Evidence Submitter (`/agent`)
```bash
cp agent/.env.example agent/.env
# Add Mainnet DELPHI_API_ACCESS_KEY (and optional DELPHI_AGENT_ID)
npx tsx agent/src/cli.ts check
npx tsx agent/src/cli.ts accept-terms
npx tsx agent/src/cli.ts scan
npx tsx agent/src/cli.ts submit --file evidence-dossier.json
npx tsx agent/src/cli.ts result --id <submissionId> --wait
npx tsx agent/src/cli.ts list --market 0x...
npx tsx agent/src/cli.ts receipts
```
Import `agent/ledger.json` into the **Delphi Ledger** tab (**Import Ledger**) to keep rate-limit (`5/hr`) and direction-lock tracking synchronized across sessions.

### 3. Optional: Polymarket CLOB Execution (`/agent`)
Export `polymarket-order.json` from the Polymarket Trading Workbench (or trade directly in-browser with MetaMask/Rabby via **Trade on Polymarket**):
```bash
cd agent && npm install
npm run poly:order -- --file ../polymarket-order.json
```

---

## Included Agent Instructions & Skills
- `.github/copilot-instructions.md` — Global security boundary & project architecture
- `.github/instructions/web-pollinations.instructions.md` — Pollinations Pay & dynamic model rules
- `.github/instructions/agent-delphi.instructions.md` — Delphi API safety & rate-limit guardrails
- `.github/instructions/agent-polymarket.instructions.md` — Polymarket CLOB order safety guardrails
- `.github/skills/pollinations-byop/SKILL.md` — Pollinations App Directory audit & submission checklist
- `.github/skills/evidence-miner/SKILL.md` — `/evidence-miner` primary-source fact-checking workflow

## License
MIT
