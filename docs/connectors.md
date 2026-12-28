# Connectors

Connection metadata lives in `brand_connectors`. API keys live in Supabase
Vault. The SPA pastes a key once through `save_brand_connector` and afterwards
only sees `secret_hint` (last four characters). Ingest reads decrypted secrets
with the service role.

## Providers

| Provider | Metrics | Auth | `external_account_id` |
|---|---|---|---|
| `posthog` | pageviews, users, top paths | Personal API key (`query:read`) | PostHog project ID |
| `gsc` | clicks, impressions, position, top queries | Google Cloud service account JSON | GSC property URL (`sc-domain:example.com` or `https://example.com/`) |
| `omnisocials` | impressions, engagement, reach, followers (plus per-platform) | OmniSocials API key (`omsk_…`) | Optional workspace label |
| `meta` | publishing / insights (Settings → Socials) | Access token | Page / account id |

The SPA **never** calls PostHog, Search Console, or OmniSocials. Dashboards read
`metric_snapshots` through RLS only.

## Secrets

Keys are stored per brand + provider in Vault (`vault.secrets`), referenced by
`brand_connectors.vault_secret_id`. Authenticated clients cannot select
`vault.decrypted_secrets`.

Ingest only needs:

| Env | What |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role — writes metrics, reads Vault via RPC |
| `POSTHOG_HOST` | Default `https://us.posthog.com` (use `https://eu.posthog.com` if needed) |

Per-brand PostHog / GSC / OmniSocials / Meta keys come from Vault, not env.

### Search Console SA steps

1. Create a Google Cloud service account and download its JSON key.
2. Enable the **Search Console API** on that project.
3. In Search Console, add the SA email as a user on each property.
4. Paste the JSON into Settings → Analytics for that brand. Store the exact
   property URL as the account id.

## Ingest

`brandcommand-ingest/` runs on the worker host (Docker Compose next to the scheduler), or
locally:

```bash
cd brandcommand-ingest
cp .env.example .env
# fill SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
npm install
npm run dev
```

It loads the service-role key at start, pulls the previous UTC day for every
`active` connector, decrypts that row’s Vault secret, upserts
`metric_snapshots`, and sets the connector to `error` if a provider call fails.

## SPA

- **Connect:** Settings → Analytics. Pastes the key once, stores project/site
  id, sets status `active`. The key is never returned.
- **Read:** `/{brand}/analytics` reads `metric_snapshots` (7d / 30d chips).
  Home shows a 7-day teaser.
