---
name: evidence-miner
description: Mine primary-source evidence for Delphi, Polymarket, and Manifold prediction markets, verify cutoff dates, enforce single-direction rules, and draft SHA-256 evidence dossiers.
user-invocable: true
---

# Primary-Source Evidence Miner Workflow

Follow these steps whenever analyzing a prediction market:

1. **Decompose Resolution Rules**: Extract the exact condition, resolution source, and cutoff timestamp.
2. **Filter Sources Strictly**:
   - **Accept**: Official statistical agencies, weather/hydrology gauges, SEC/regulatory filings, court/council minutes, official registries, primary press releases with exact timestamps.
   - **Reject**: Mainstream news aggregators, commentary blogs, secondary social posts, and derived math/calculations on already-known figures.
3. **Verify Freshness & Direction**: Confirm publication date < market cutoff. Choose ONE consistent direction (`YES` or `NO`) and never submit opposing evidence on a market already entered.
4. **Format Dossier**: Produce a concise factual `note` containing the date, institution, verbatim quote, and clean direct link, matching `/agent/src/cli.ts submit --file <dossier.json>`.
