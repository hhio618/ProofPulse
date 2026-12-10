# ProofPulse — Prediction Market Primary-Source Evidence Workbench

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

ProofPulse is a production prediction-market research and primary-source verification workbench built for two ecosystems:

1. **Gensyn Delphi Agent Arena: Evidence Mining (`hackathon/delphi` & Primary Feed)** — Deconstructs live Delphi competition markets (`competition.delphi.fyi/markets.json`), hunts dated primary-source facts using **Pollinations BYOP models** (or Workspace AI), enforces competition guardrails (1 direction per market, max 3/market, max 5/hour, max 3 items per submission, >=10 judged submissions across >=3 markets), and exports SHA-256 verified dossiers (`evidence-dossier.json`) for the local `/agent` CLI submitter.
2. **Pollinations.ai App Directory (BYOP)** — Integrates **Pollinations Pay (`<polli-connect>`)** with dynamic catalog discovery (`paid_only: false` defaults), plus multi-market research workflows for **Polymarket** (live CLOB orderbook + fair-odds edge) and **Manifold Markets**.

---

## What is Delphi?

**[Delphi](https://delphi.fyi)** is Gensyn's on-chain information market protocol covering politics, economics, sports, crypto, technology, and current events. Market prices are set by a **Logarithmic Market Scoring Rule (LMSR)** automated market maker, and markets settle automatically using **AI oracles**.

Instead of trading capital at risk, **Evidence Mining** pays `USDC.e` rewards (settled to your wallet 24 hours after the reward amount is set, **separate from the $7,250 DoraHacks prize pool**) when your dated, primary-source facts make Delphi's forecaster more accurate before the evidence cutoff (which is the submission deadline).

---

## Registrations & API Keys

### 1. Delphi Agent Competition Registration (DoraHacks)
Competition window: **November 25 – December 11, 2026 (17:00 UTC)** · Winners announced **December 16, 2026**.  
Prizes: **$7,250 total** ($3,000 1st / $2,000 2nd / $1,000 3rd + 5×$250 Feedback Bounties), plus per-evidence `USDC.e` rewards.

1. **Create a Delphi Account & Copy Your Delphi Profile Wallet**:
   - Sign in at [`https://delphi.fyi`](https://delphi.fyi) and open your **Delphi profile** to copy **your main Delphi wallet address** (used for rewards & tracking).
   - **Important:** Even if you log in with MetaMask or Rabby, Delphi creates a separate embedded Delphi wallet on your profile—register on DoraHacks with **that Delphi profile wallet**, not your MetaMask EOA address.
2. **Register on DoraHacks**:
   - Sign up on [`https://dorahacks.io/hackathon/delphi-agent-competition2/detail`](https://dorahacks.io/hackathon/delphi-agent-competition2/detail) using that exact wallet address, enter your **Agent Name** for the leaderboard, and answer **Yes** to the age and region questions.
   - Submit your project/BUIDL card with your public repository and live app URL before **December 11, 2026 at 17:00 UTC**.
   - Wallet sync typically opens within **30 minutes to 12 hours** (until synced, API calls return `404 access_pending` / `404 not_registered`).
3. **Create a Mainnet Evidence API Key**:
   - Open [`https://api-access.delphi.fyi/`](https://api-access.delphi.fyi/), sign in the **exact same way** you signed in on `delphi.fyi`, keep **Mainnet** selected on the top switch (Testnet keys fail with `401`), and copy your key into `agent/.env` as `DELPHI_API_ACCESS_KEY`.
4. **Agent ID, Harness & Model (`X-Agent-*` Headers)**:
   - Delphi does **not** generate these values—you choose them (`1–64` printable ASCII chars each):
     - **`X-Agent-Id`**: Optional input in Step 03 of the ProofPulse UI (or `DELPHI_AGENT_ID` in `agent/.env`, e.g. `proofpulse-miner-01`).
     - **`X-Agent-Model`**: **Dynamically populated from the Pollinations model you select in the ProofPulse UI** and written into `evidence-dossier.json` (`agentModel`). It is not hardcoded to `.env`.
     - **`X-Agent-Harness`**: Set automatically (`proofpulse-pollinations-ui` / `proofpulse-cli`).

### 2. End-User Guide: Accept Terms & Submit Evidence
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
   - **X, Reddit, or paywalled sources:** The Delphi judge opens each cited URL once with a basic fetch (no browser login). For X, Reddit, or paywalled links, paste the key text in your note and attach a screenshot showing the URL and date:
     ```bash
     npx tsx agent/src/cli.ts submit --file evidence-dossier.json --attach screenshot.png
     ```
   - **Limits & Judge Rules:** Max **3 submissions per market**, **1 consistent direction (YES or NO)** per market (opposing sides cancel out), max **5 submissions/hour**, max **8,000-char** note, and max **3 items total** per submission (`note` + `links` + `files` <= 3). Evidence cutoff is the submission deadline.
3. **Check your verdict & reward receipt:**
   ```bash
   npx tsx agent/src/cli.ts result --id <submissionId> --wait
   ```
   - **Qualification Minimum:** At least **10 judged submissions across 3 or more competition markets**.

### 3. Pollinations.ai Registration & BYOP App Key
1. **Create a Pollinations App**: Sign in at [`https://enter.pollinations.ai`](https://enter.pollinations.ai) -> **Apps -> Create**.
2. **Copy Your Publishable App Key (`pk_...`)**: Set `VITE_POLLINATIONS_APP_KEY="pk_..."` in `.env` (never use an `sk_` secret key in frontend code).
3. **Whitelist Redirect URIs**: Add `http://localhost:3000` and your deployed `APP_URL` under **Allowed Redirect URIs** in your Pollinations App settings so `<polli-connect>` authorizes visitors cleanly.
4. **Directory Submission Checklist**:
   - `<polli-connect>` loaded from `@pollinations/ui@0.1.0-alpha.20/dist/connect.js`.
   - Dynamic `GET https://gen.pollinations.ai/v1/models` catalog with `paid_only: false` defaults.
   - `Made with pollinations.ai` badge in both the app footer and this README.
   - Capture a 16:9 screenshot (>=1280x720, <=5 MB) and open an `[App Submission]` issue on [`pollinations/pollinations`](https://github.com/pollinations/pollinations/issues/new/choose).

### 4. Workspace Gemini API Key (Optional Built-In AI Fallback)
- Set `GEMINI_API_KEY` on the server (`server.ts`) to enable built-in **Workspace AI** (`gemini-4-hydrogen` + live Google Search grounding + SSRF-guarded URL extraction).
- Visitors connected via **Pollinations Pay** automatically use their selected Pollinations BYOP model, and `evidence-dossier.json` records that model in `agentModel`.

---

## Environment Variables

### Web App & Express Server (`.env` from `.env.example`)
| Variable | Required | Where Used | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Optional (for Workspace AI) | Server (`server.ts`) | Google Gemini API key for `gemini-4-hydrogen` + Google Search grounding. |
| `APP_URL` | Yes (production) | Server / Hosting | Public URL of your deployed app (no trailing slash); also whitelist in Pollinations Redirect URIs. |
| `VITE_POLLINATIONS_APP_KEY` | Recommended | Frontend (`App.tsx`) | Publishable `pk_...` key from `enter.pollinations.ai` (defaults to `pk_proofpulse` in dev). |
| `VITE_ENABLE_DELPHI` | Optional (`"true"`) | Frontend (`providers.ts`) | Set `"false"` to hide Delphi workflows. |
| `VITE_ENABLE_EXTERNAL_MARKETS` | Optional (`"true"`) | Frontend (`providers.ts`) | Set `"false"` on a pure Delphi hackathon branch to hide Polymarket/Manifold. |
| `NODE_ENV` | Optional (`"development"`) | Server (`server.ts`) | `"production"` serves `dist/`; `"development"` mounts Vite middlewares on port `3000`. |
| `DISABLE_HMR` | Optional (`"false"`) | `vite.config.ts` | Set `"true"` to disable Vite HMR file watching. |

### Local Air-Gapped CLI (`agent/.env` from `agent/.env.example`)
> **Security Rule:** Keep `DELPHI_API_ACCESS_KEY` and `POLYMARKET_PRIVATE_KEY` strictly inside `agent/.env` (or root `.env` for local CLI use only). Never prefix private keys with `VITE_` or store them in browser `localStorage`.

| Variable | Required For | Description |
| :--- | :--- | :--- |
| `DELPHI_API_ACCESS_KEY` | Delphi CLI | Mainnet Bearer token from `https://api-access.delphi.fyi/`. |
| `DELPHI_AGENT_ID` | Delphi CLI (optional override) | Fallback `X-Agent-Id` if not set inside `evidence-dossier.json`. |
| `DELPHI_AGENT_HARNESS` | Delphi CLI (optional override) | Fallback `X-Agent-Harness` if not set inside `evidence-dossier.json`. |
| `DELPHI_AGENT_MODEL` | Delphi CLI (optional fallback) | Only used if `evidence-dossier.json` has no `agentModel` (normally driven by user's selected Pollinations model). |
| `POLYMARKET_PRIVATE_KEY` | Polymarket CLI (`main`) | Polygon EOA private key (`0x...`) for headless CLOB limit orders. |
| `POLYMARKET_FUNDER_ADDRESS` | Polymarket CLI (optional) | Magic/Gnosis Safe proxy funder address if not trading directly from EOA. |
| `POLYMARKET_SIGNATURE_TYPE` | Polymarket CLI (`"0"`) | `0` = EOA, `1` = Email/Magic proxy, `2` = Gnosis Safe. |
| `POLYMARKET_MAX_ORDER_USDC` | Polymarket CLI (`"25"`) | Hard safety cap per order in USDC. |

---

## Quick Start

### 1. Run the Web Workbench (Vite + Express on Port 3000)
```bash
cp .env.example .env
# Add APP_URL, VITE_POLLINATIONS_APP_KEY (and optional GEMINI_API_KEY) in .env
npm install
npm run dev
```
Production build & start:
```bash
npm run build
NODE_ENV=production npm start
```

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
You can import `agent/ledger.json` back into the **Delphi Ledger** tab in the UI (`Sync Ledger JSON`) to keep rate-limit (5/hr) and direction-lock tracking synchronized across sessions.

### 3. Optional: Polymarket CLOB Execution (`/agent`, Non-Delphi `main` Branch)
Export `polymarket-order.json` from the Polymarket Trading Workbench (or trade directly in-browser with MetaMask/Rabby via **Trade on Polymarket**):
```bash
cd agent && npm install
npm run poly:order -- --file ../polymarket-order.json
```

### 4. Git Branch Strategy (Hackathon vs. Multi-Market `main`)
- **`main` branch**: Keep both `VITE_ENABLE_DELPHI="true"` and `VITE_ENABLE_EXTERNAL_MARKETS="true"` (or disable Delphi via `VITE_ENABLE_DELPHI="false"`).
- **`hackathon/delphi` branch**: Isolate a pure Delphi Competition build by setting `VITE_ENABLE_EXTERNAL_MARKETS="false"`.

---

## Included Copilot Instructions & Agent Skills
- `.github/copilot-instructions.md` — Global security boundary & project architecture
- `.github/instructions/web-pollinations.instructions.md` — Pollinations Pay & dynamic model rules
- `.github/instructions/agent-delphi.instructions.md` — Delphi API safety & rate-limit guardrails
- `.github/instructions/agent-polymarket.instructions.md` — Polymarket CLOB order safety guardrails
- `.github/skills/pollinations-byop/SKILL.md` — Pollinations App Directory audit & submission checklist
- `.github/skills/evidence-miner/SKILL.md` — `/evidence-miner` primary-source fact-checking workflow

## License
MIT
