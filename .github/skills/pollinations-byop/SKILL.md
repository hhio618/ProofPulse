---
name: pollinations-byop
description: Audit and prepare ProofPulse for Pollinations.ai App Directory submission using Pollinations Pay (BYOP), polli-connect, dynamic models, and badge compliance.
user-invocable: true
---

# Pollinations BYOP & App Directory Audit

Run this checklist before submitting to `https://github.com/pollinations/pollinations`:

1. **Widget Script Check**: Verify `index.html` loads `https://cdn.jsdelivr.net/npm/@pollinations/ui@0.1.0-alpha.20/dist/connect.js`.
2. **No Embedded Secrets**: Verify zero `sk_` tokens and zero raw API key `<input>` elements exist in frontend code.
3. **App Key & Redirect URIs**: Create a publishable `pk_` key at `https://enter.pollinations.ai` -> Apps -> Create and whitelist your deployment URL as a Redirect URI.
4. **Dynamic Model Discovery**: Verify `GET https://gen.pollinations.ai/v1/models` is fetched dynamically and default text/audio models have `paid_only === false`.
5. **Attribution Badge**: Confirm `badge-made-with.svg` linked to `https://pollinations.ai/?ref=badge` appears in both `README.md` and the app footer.
6. **Submission Assets**: Capture a 16:9 screenshot (>=1280x720, <=5 MB) and open a `[App Submission]` issue in `pollinations/pollinations`.
