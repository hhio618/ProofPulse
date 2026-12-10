# ProofPulse — Prediction Market Evidence Workbench

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

ProofPulse is a dual-purpose prediction market evidence mining workbench built for:

1. **Gensyn Delphi Agent Arena: Evidence Mining** — Deconstructs live prediction markets, hunts dated primary-source facts, enforces one-direction & rate-limit guardrails (max 3 per market, max 5/hour, >=10 judged submissions across >=3 markets), and exports SHA-256 verified dossiers for the local `/agent` CLI submitter.
2. **Pollinations.ai App Directory (BYOP)** — Supports Pollinations Pay (`<polli-connect>`) with dynamic catalog discovery (`paid_only: false`), plus multi-market adapters for **Delphi**, **Manifold Markets**, **Polymarket**, and **Custom Claims**.

## Quick Start

### 1. Web Workbench (Vite + Express)
```bash
npm install
npm run dev
```

### 2. Local Delphi Evidence Submitter (`/agent`)
Install Gensyn's official Delphi skill for GitHub Copilot if desired:
```bash
npx skills add https://github.com/gensyn-ai/gensyn-delphi-skills --skill delphi --agent github-copilot
```

Configure `agent/.env` from `agent/.env.example`:
```bash
cp agent/.env.example agent/.env
# Add DELPHI_API_ACCESS_KEY from https://api-access.delphi.fyi/
```

Run CLI commands:
```bash
npx tsx agent/src/cli.ts check
npx tsx agent/src/cli.ts accept-terms
npx tsx agent/src/cli.ts scan
npx tsx agent/src/cli.ts submit --file evidence-dossier.json
npx tsx agent/src/cli.ts receipts
```

## Copilot Agent Skills Included
- `.github/copilot-instructions.md` — Global security boundary & project architecture
- `.github/instructions/web-pollinations.instructions.md` — Pollinations Pay & dynamic model rules
- `.github/instructions/agent-delphi.instructions.md` — Delphi API safety & rate-limit guardrails
- `.github/skills/pollinations-byop/SKILL.md` — Pollinations App Directory audit & submission checklist
- `.github/skills/evidence-miner/SKILL.md` — `/evidence-miner` primary-source fact-checking workflow

## License
MIT
