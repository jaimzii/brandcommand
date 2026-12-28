# BrandCommand

> **What this is:** An internal multi-brand marketing console: content planner plus analytics rollups · **Created:** 2026-12-28 · **Status:** private portfolio extract

This is a copy prepared for a portfolio. It is disconnected from live systems and ships with blank or placeholder config.

## Problem

Running several brands means several schedulers and several analytics dashboards.

## Architecture

- React, Vite, TypeScript, Tailwind CSS v4
- Supabase: Google sign-in, Postgres with row-level security on `brand_id`, Edge Functions
- `brandcommand-ingest/`: separate Node job that pulls analytics per brand
- Per-brand connector keys are stored in Supabase Vault; the browser only sees the last four characters
- Deploy config for a static host (`vercel.json`, `public/_redirects`) with no project linked

See `docs/` for the schema, RLS policy, connectors and scheduling.

## What it proves

Full-stack product work with tenant isolation enforced in the database, not only in the interface.

## What it does not claim

- Not a public SaaS. It was designed for a few brands and a few users.
- The scheduling service it calls is not in this repo.
- The demo mode shows sample brands, not real analytics.

## Status

Internal tool, last changed August 2026 in the original.

## Run locally

```bash
npm install
cp .env.example .env.local   # VITE_SKIP_AUTH=true uses demo brands
npm run dev
```

To run against a database, create your own Supabase project and apply `supabase/migrations/` in order.
