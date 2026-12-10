---
applyTo: "src/**"
---

# Pollinations Pay (BYOP) & Web Workbench Rules

1. **Widget Script**: Use ONLY `<script defer src="https://cdn.jsdelivr.net/npm/@pollinations/ui@0.1.0-alpha.20/dist/connect.js"></script>` for `<polli-connect>`. Do NOT use `gen.pollinations.ai/connect.js`.
2. **Authentication**: Read `connect.apiKey` from the `<polli-connect>` `change` event. NEVER add a manual `sk_` text input field or embed a developer `sk_` key.
3. **Dynamic Model Catalog**: Fetch models from `GET https://gen.pollinations.ai/v1/models`. Default only to active models where `paid_only === false` (e.g., `openai/gpt-5.4-nano`, `openai/tts-1`).
4. **Balance Check**: Fetch Pollen balance from `GET https://gen.pollinations.ai/account/balance` with `Authorization: Bearer ${apiKey}` when connected.
5. **Attribution**: Keep the clickable `badge-made-with.svg` badge linked to `https://pollinations.ai/?ref=badge` visible in the footer.
